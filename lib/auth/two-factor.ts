// Two-step sign-in for the owner: an authenticator-app code (TOTP) after the password, plus ten single-use recovery
// codes. Optional: offered on the welcome screen after sign-up and in Profile, off until the owner confirms a code.
// The secret is sealed with the app secret (lib/secret-box.ts); recovery codes are stored only as hashes.

import { createHmac, timingSafeEqual } from "node:crypto"
import { getDb } from "../db"
import { open, seal } from "../secret-box"
import { appSecret } from "../secret"
import { hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret, otpauthUri } from "./totp"

export type TwoFactorStatus = { enabled: boolean; enabledAt: string | null; recoveryLeft: number }

type Row = {
    email: string
    totp_secret: string | null
    totp_pending: string | null
    totp_enabled_at: string | null
    totp_last_step: number | null
    totp_recovery: string | null
}

const COLS = "email, totp_secret, totp_pending, totp_enabled_at, totp_last_step, totp_recovery"

const load = async (ownerId: string): Promise<Row | null> => {
    const { data } = await getDb().from("app_owner").select(COLS).eq("id", ownerId).maybeSingle()
    return (data as Row | null) ?? null
}

const recoveryHashes = (row: Row): string[] => {
    try {
        const v = JSON.parse(row.totp_recovery ?? "[]")
        return Array.isArray(v) ? v.filter((h): h is string => typeof h === "string") : []
    } catch {
        return []
    }
}

export const twoFactorEnabled = (row: Pick<Row, "totp_secret">): boolean => !!row.totp_secret

export const getTwoFactorStatus = async (ownerId: string): Promise<TwoFactorStatus> => {
    const row = await load(ownerId)
    if (!row || !twoFactorEnabled(row)) return { enabled: false, enabledAt: null, recoveryLeft: 0 }
    return { enabled: true, enabledAt: row.totp_enabled_at, recoveryLeft: recoveryHashes(row).length }
}

/** Starts setup: a new secret the owner adds to their app. Nothing changes at sign-in until it is confirmed. */
export const beginTwoFactorSetup = async (ownerId: string): Promise<{ secret: string; uri: string } | { error: string }> => {
    const row = await load(ownerId)
    if (!row) return { error: "Account not found." }
    if (twoFactorEnabled(row)) return { error: "Two-step sign-in is already on." }
    const secret = newTotpSecret()
    const { error } = await getDb().from("app_owner").update({ totp_pending: seal(secret) }).eq("id", ownerId)
    if (error) return { error: error.message }
    return { secret, uri: otpauthUri(secret, row.email) }
}

/** Confirms setup with a code from the app; turns two-step sign-in on and returns the recovery codes (shown once). */
export const confirmTwoFactorSetup = async (ownerId: string, code: string): Promise<{ recoveryCodes: string[] } | { error: string }> => {
    const row = await load(ownerId)
    const secret = row ? open(row.totp_pending) : null
    if (!row || !secret) return { error: "Setup expired. Start again." }
    const step = matchTotp(secret, code)
    if (step === null) return { error: "That code is not right. Check the time on your phone and try the newest code." }
    const recoveryCodes = newRecoveryCodes()
    const { error } = await getDb().from("app_owner").update({
        totp_secret: seal(secret),
        totp_pending: null,
        totp_enabled_at: new Date().toISOString(),
        totp_last_step: step,
        totp_recovery: JSON.stringify(recoveryCodes.map(hashRecoveryCode)),
    }).eq("id", ownerId)
    if (error) return { error: error.message }
    return { recoveryCodes }
}

/**
 * Checks a second-step code: an authenticator code (each works once) or an unused recovery code (used up here).
 * True when two-step sign-in is off, so callers can always ask.
 */
export const checkSecondFactor = async (ownerId: string, code: string): Promise<boolean> => {
    const row = await load(ownerId)
    if (!row) return false
    if (!twoFactorEnabled(row)) return true
    const db = getDb()
    const secret = open(row.totp_secret)
    if (secret && /^\s*\d{3}\s?\d{3}\s*$/.test(code)) {
        const step = matchTotp(secret, code, Date.now(), row.totp_last_step ?? -1)
        if (step === null) return false
        await db.from("app_owner").update({ totp_last_step: step }).eq("id", ownerId)
        return true
    }
    const hashes = recoveryHashes(row)
    const given = Buffer.from(hashRecoveryCode(code))
    const i = hashes.findIndex((h) => h.length === given.length && timingSafeEqual(Buffer.from(h), given))
    if (i < 0) return false
    hashes.splice(i, 1)
    await db.from("app_owner").update({ totp_recovery: JSON.stringify(hashes) }).eq("id", ownerId)
    return true
}

/** Turns two-step sign-in off, after a current code or a recovery code. */
export const disableTwoFactor = async (ownerId: string, code: string): Promise<{ error?: string }> => {
    if (!(await checkSecondFactor(ownerId, code))) return { error: "That code is not right." }
    const { error } = await getDb().from("app_owner").update({ totp_secret: null, totp_pending: null, totp_enabled_at: null, totp_last_step: null, totp_recovery: null }).eq("id", ownerId)
    return error ? { error: error.message } : {}
}

/** Replaces the recovery codes (the old ones stop working), after a current code. */
export const renewRecoveryCodes = async (ownerId: string, code: string): Promise<{ recoveryCodes: string[] } | { error: string }> => {
    const row = await load(ownerId)
    if (!row || !twoFactorEnabled(row)) return { error: "Two-step sign-in is off." }
    if (!(await checkSecondFactor(ownerId, code))) return { error: "That code is not right." }
    const recoveryCodes = newRecoveryCodes()
    const { error } = await getDb().from("app_owner").update({ totp_recovery: JSON.stringify(recoveryCodes.map(hashRecoveryCode)) }).eq("id", ownerId)
    return error ? { error: error.message } : { recoveryCodes }
}

// Between the password and the code, the browser holds a short-lived signed ticket that says "this password was
// right". It is not a session: it opens nothing but the code step.
const TICKET_SECONDS = 5 * 60
const signTicket = (payload: string) => createHmac("sha256", appSecret()).update(`two-factor.${payload}`).digest("base64url")

export const createTwoFactorTicket = (ownerId: string, email: string, now = Date.now()): string => {
    const payload = Buffer.from(JSON.stringify({ uid: ownerId, email, exp: Math.floor(now / 1000) + TICKET_SECONDS })).toString("base64url")
    return `${payload}.${signTicket(payload)}`
}

export const readTwoFactorTicket = (ticket: string, now = Date.now()): { uid: string; email: string } | null => {
    const [payload, sig] = (ticket ?? "").split(".")
    if (!payload || !sig) return null
    const expected = Buffer.from(signTicket(payload))
    const given = Buffer.from(sig)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    try {
        const t = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { uid?: unknown; email?: unknown; exp?: unknown }
        if (typeof t.uid !== "string" || typeof t.email !== "string" || typeof t.exp !== "number" || t.exp * 1000 <= now) return null
        return { uid: t.uid, email: t.email }
    } catch {
        return null
    }
}

/** Last resort for an owner locked out with no phone and no recovery code (`npm run reset-2fa`, on the server). */
export const resetTwoFactorForAll = async (): Promise<number> => {
    const { data } = await getDb().from("app_owner").select("id").not("totp_secret", "is", null)
    const ids = ((data ?? []) as { id: string }[]).map((r) => r.id)
    if (ids.length) await getDb().from("app_owner").update({ totp_secret: null, totp_pending: null, totp_enabled_at: null, totp_last_step: null, totp_recovery: null }).in("id", ids)
    return ids.length
}
