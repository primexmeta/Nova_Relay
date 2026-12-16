// The owner's login: a password (scrypt hash in app_owner) and a signed session cookie. No external auth service.
// No database or Next imports, so the proxy, server actions and the Express server can all use it.

import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"
import { appSecret } from "../secret"

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>

export const SESSION_COOKIE = "mkt_session"
export const SESSION_DAYS = 30

/** sid names the owner_sessions row (lib/auth/owner.ts checks it is still there). */
export type Session = { uid: string; email: string; exp: number; sid: string }

export const hashPassword = async (password: string): Promise<string> => {
    const salt = randomBytes(16)
    const key = await scrypt(password, salt, 64)
    return `scrypt$${salt.toString("base64url")}$${key.toString("base64url")}`
}

export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
    const [kind, salt, key] = stored.split("$")
    if (kind !== "scrypt" || !salt || !key) return false
    const expected = Buffer.from(key, "base64url")
    const actual = await scrypt(password, Buffer.from(salt, "base64url"), expected.length)
    return actual.length === expected.length && timingSafeEqual(actual, expected)
}

const sign = (payload: string) => createHmac("sha256", appSecret()).update(`session.${payload}`).digest("base64url")

export const newSessionId = () => randomBytes(24).toString("base64url")

export const createSessionToken = (uid: string, email: string, sid: string, now = Date.now()): string => {
    const payload = Buffer.from(JSON.stringify({ uid, email, sid, exp: Math.floor(now / 1000) + SESSION_DAYS * 86400 })).toString("base64url")
    return `${payload}.${sign(payload)}`
}

export const readSessionToken = (token: string | undefined | null, now = Date.now()): Session | null => {
    if (!token) return null
    const [payload, sig] = token.split(".")
    if (!payload || !sig) return null
    const expected = Buffer.from(sign(payload))
    const given = Buffer.from(sig)
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
    try {
        const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Session
        return s.exp * 1000 > now && s.uid && typeof s.sid === "string" && s.sid ? s : null
    } catch {
        return null
    }
}

/** The session from a raw Cookie header (Express, SSE). */
export const sessionFromCookieHeader = (header: string | undefined): Session | null => {
    const m = (header ?? "").split(/;\s*/).find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    return readSessionToken(m ? decodeURIComponent(m.slice(SESSION_COOKIE.length + 1)) : null)
}

export const sessionCookieOptions = () => ({
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
})
