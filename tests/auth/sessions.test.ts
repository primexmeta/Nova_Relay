import { beforeAll, describe, expect, test } from "vitest"
import { getDb } from "../../lib/db"
import { createSessionToken, readSessionToken, SESSION_COOKIE } from "../../lib/auth/session"
import { closeOtherSessions, closeSession, liveSessionFromCookieHeader, liveSessionFromToken, openSession } from "../../lib/auth/session-store"

// A signed cookie only works while its owner_sessions row exists: signing out, changing the password or
// "sign out other browsers" end it on the server, not just in the browser that clicked.

let ownerId = ""
beforeAll(async () => {
    const { data, error } = await getDb().from("app_owner").insert({ email: "owner@example.com", password_hash: "scrypt$x$y" }).select("id").single()
    if (error) throw new Error(error.message)
    ownerId = data.id as string
})

const tokenFor = async () => createSessionToken(ownerId, "owner@example.com", await openSession(ownerId, "test"))

describe("owner sessions", () => {
    test("a fresh session is live, from the token and from a Cookie header", async () => {
        const token = await tokenFor()
        expect((await liveSessionFromToken(token))?.uid).toBe(ownerId)
        expect((await liveSessionFromCookieHeader(`a=b; ${SESSION_COOKIE}=${encodeURIComponent(token)}`))?.uid).toBe(ownerId)
    })

    test("signing out ends that session even though the cookie is still validly signed", async () => {
        const token = await tokenFor()
        const s = readSessionToken(token)!
        await closeSession(s.sid)
        expect(readSessionToken(token)).not.toBeNull()
        expect(await liveSessionFromToken(token)).toBeNull()
    })

    test("closing the other sessions keeps only the current one", async () => {
        const mine = await tokenFor()
        const other = await tokenFor()
        await closeOtherSessions(ownerId, readSessionToken(mine)!.sid)
        expect(await liveSessionFromToken(mine)).not.toBeNull()
        expect(await liveSessionFromToken(other)).toBeNull()
    })

    test("a cookie from before session ids (no sid) is refused", async () => {
        const { createHmac } = await import("node:crypto")
        const { appSecret } = await import("../../lib/secret")
        const payload = Buffer.from(JSON.stringify({ uid: ownerId, email: "owner@example.com", exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")
        const old = `${payload}.${createHmac("sha256", appSecret()).update(`session.${payload}`).digest("base64url")}`
        expect(readSessionToken(old)).toBeNull()
        expect(await liveSessionFromToken(old)).toBeNull()
    })

    test("a session of another owner id does not pass", async () => {
        const sid = await openSession(ownerId)
        const forged = createSessionToken("00000000-0000-0000-0000-000000000000", "x@example.com", sid)
        expect(await liveSessionFromToken(forged)).toBeNull()
    })
})
