// The owner's login inside Next (server actions, pages, the proxy): who is signed in, signing in and out, and the
// first-run account. One person owns an install; their email and password hash live in app_owner.

import { cache } from "react"
import { cookies, headers } from "next/headers"
import { getDb } from "@/lib/db"
import { SESSION_COOKIE, createSessionToken, hashPassword, readSessionToken, sessionCookieOptions, verifyPassword } from "./session"
import { closeOtherSessions, closeSession, liveSessionFromToken, openSession } from "./session-store"
import { checkSecondFactor, createTwoFactorTicket, readTwoFactorTicket } from "./two-factor"

export type Owner = { id: string; email: string; sid: string }

export const MIN_PASSWORD = 10

/** The signed-in owner from the session cookie, or null (also when that browser was signed out from elsewhere). */
export const getSession = cache(async (): Promise<Owner | null> => {
    const s = await liveSessionFromToken((await cookies()).get(SESSION_COOKIE)?.value)
    return s ? { id: s.uid, email: s.email, sid: s.sid } : null
})

// Server actions are public HTTP endpoints, so each one checks the caller itself. Memoized per request.
export const requireOwner = cache(async (): Promise<Owner> => {
    const owner = await getSession()
    if (!owner) throw new Error("Unauthorized")
    return owner
})

/** True until the first person creates the owner account. */
export const ownerSetupNeeded = async (): Promise<boolean> => {
    const { count, error } = await getDb().from("app_owner").select("id", { count: "exact", head: true })
    return !error && (count ?? 0) === 0
}

const startSession = async (id: string, email: string) => {
    const sid = await openSession(id, (await headers()).get("user-agent"))
    ;(await cookies()).set(SESSION_COOKIE, createSessionToken(id, email, sid), sessionCookieOptions())
}

// One app process serves every request, so a promise chain kept on globalThis (shared by every copy of this module)
// makes "is there an owner yet?" and the insert one step: two sign-ups at once can never create two owners.
const ownerSetupLock = globalThis as typeof globalThis & { __novaOwnerSetup?: Promise<unknown> }
const oneAtATime = <T>(run: () => Promise<T>): Promise<T> => {
    const next = (ownerSetupLock.__novaOwnerSetup ?? Promise.resolve()).catch(() => undefined).then(run)
    ownerSetupLock.__novaOwnerSetup = next
    return next
}

export const createOwnerAccount = (email: string, password: string): Promise<{ error?: string }> =>
    oneAtATime(() => createOwnerAccountNow(email, password))

const createOwnerAccountNow = async (email: string, password: string): Promise<{ error?: string }> => {
    const clean = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return { error: "Enter a valid email address." }
    if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` }
    if (!(await ownerSetupNeeded())) return { error: "The owner account already exists. Sign in instead." }
    const { data, error } = await getDb().from("app_owner").insert({ email: clean, password_hash: await hashPassword(password) }).select("id, email").single()
    if (error) return { error: error.code === "23505" ? "The owner account already exists. Sign in instead." : error.message }
    await startSession(data.id, data.email)
    return {}
}

/** Step one: the password. With two-step sign-in on, no session yet: a ticket for the code step instead. */
export const signInOwner = async (email: string, password: string): Promise<{ error?: string; twoFactorTicket?: string }> => {
    const clean = email.trim().toLowerCase()
    const denied = { error: "Wrong email or password." }
    const { data } = await getDb().from("app_owner").select("id, email, password_hash, totp_secret").eq("email", clean).maybeSingle()
    if (!data || !(await verifyPassword(password, data.password_hash))) return denied
    if (data.totp_secret) return { twoFactorTicket: createTwoFactorTicket(data.id, data.email) }
    await startSession(data.id, data.email)
    return {}
}

/** Step two: the code from the authenticator app, or a recovery code. */
export const completeTwoFactorSignIn = async (ticket: string, code: string): Promise<{ error?: string }> => {
    const t = readTwoFactorTicket(ticket)
    if (!t) return { error: "That took too long. Enter your password again." }
    if (!(await checkSecondFactor(t.uid, code))) return { error: "That code is not right." }
    await startSession(t.uid, t.email)
    return {}
}

/** Local development: sign in as the owner without the password (DEV_LOGIN=1, never in production). */
export const devLoginEnabled = () => process.env.NODE_ENV !== "production" && process.env.DEV_LOGIN === "1"

export const devSignInOwner = async (): Promise<{ error?: string }> => {
    if (!devLoginEnabled()) return { error: "Dev sign-in is off." }
    const { data } = await getDb().from("app_owner").select("id, email").limit(1).maybeSingle()
    if (!data) return { error: "Create the owner account first." }
    await startSession(data.id, data.email)
    return {}
}

export const signOutOwner = async () => {
    const jar = await cookies()
    const s = readSessionToken(jar.get(SESSION_COOKIE)?.value)
    if (s) await closeSession(s.sid).catch(() => undefined)
    jar.delete(SESSION_COOKIE)
}

/** Signs out every other browser; this one stays signed in. */
export const signOutOtherBrowsers = async (): Promise<void> => {
    const owner = await requireOwner()
    await closeOtherSessions(owner.id, owner.sid)
}

export const changeOwnerPassword = async (current: string, next: string): Promise<{ error?: string }> => {
    const owner = await requireOwner()
    if (next.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` }
    const { data } = await getDb().from("app_owner").select("password_hash").eq("id", owner.id).single()
    if (!data || !(await verifyPassword(current, data.password_hash))) return { error: "Your current password is wrong." }
    const { error } = await getDb().from("app_owner").update({ password_hash: await hashPassword(next) }).eq("id", owner.id)
    if (error) return { error: error.message }
    // a new password ends every other session, so a copied cookie stops working
    await closeOtherSessions(owner.id, owner.sid)
    return {}
}
