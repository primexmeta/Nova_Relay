// Server-side half of the owner's sessions: each signed cookie names an owner_sessions row, and a cookie whose row is
// gone (signed out, password changed, "sign out everywhere") no longer works. Used by Next (lib/auth/owner.ts) and
// by the Express routes (/api/db, /api/realtime). The proxy only checks the signature; pages and actions check here.

import { getDb } from "../db"
import { SESSION_DAYS, newSessionId, readSessionToken, sessionFromCookieHeader, type Session } from "./session"

/** Records a new signed-in browser and returns its id for the cookie. Also clears out expired rows. */
export const openSession = async (ownerId: string, userAgent?: string | null): Promise<string> => {
    const db = getDb()
    const nowIso = new Date().toISOString()
    await db.from("owner_sessions").delete().lt("expires_at", nowIso)
    const id = newSessionId()
    const { error } = await db.from("owner_sessions").insert({
        id,
        owner_id: ownerId,
        user_agent: userAgent ? userAgent.slice(0, 300) : null,
        expires_at: new Date(Date.now() + SESSION_DAYS * 86400 * 1000).toISOString(),
    })
    if (error) throw new Error(`Could not start the session: ${error.message}`)
    return id
}

/** True while the session's row exists, belongs to its owner and has not expired. */
export const sessionIsLive = async (s: Session | null): Promise<boolean> => {
    if (!s) return false
    try {
        const { data } = await getDb()
            .from("owner_sessions")
            .select("id")
            .eq("id", s.sid)
            .eq("owner_id", s.uid)
            .gt("expires_at", new Date().toISOString())
            .maybeSingle()
        return !!data
    } catch {
        return false
    }
}

/** The live session from a signed token, or null. */
export const liveSessionFromToken = async (token: string | undefined | null): Promise<Session | null> => {
    const s = readSessionToken(token)
    return (await sessionIsLive(s)) ? s : null
}

/** The live session from a raw Cookie header (Express, SSE), or null. */
export const liveSessionFromCookieHeader = async (header: string | undefined): Promise<Session | null> => {
    const s = sessionFromCookieHeader(header)
    return (await sessionIsLive(s)) ? s : null
}

export const closeSession = async (sid: string): Promise<void> => {
    await getDb().from("owner_sessions").delete().eq("id", sid)
}

/** Signs the owner out of every browser, except `keep` when given. */
export const closeOtherSessions = async (ownerId: string, keep?: string): Promise<void> => {
    let q = getDb().from("owner_sessions").delete().eq("owner_id", ownerId)
    if (keep) q = q.neq("id", keep)
    await q
}
