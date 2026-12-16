// Removes what OAuth no longer needs: expired requests and codes, tokens dead for a week, sealed refresh answers past
// their 60-second grace, long-revoked grants, apps (registered or metadata-URL) never approved within a day, grants for the old per-server
// URLs (/mcp/<name>), and MCP limit counters and repeat marks past their use.

import { getDb } from "../../../lib/db";
import { log } from "../../config/src/logger";
import { REFRESH_REUSE_GRACE_S } from "./config";
import { pruneUnusedDcrClients } from "./clients";

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const DAY = 24 * 60 * 60 * 1000;

export const cleanupOAuth = async (): Promise<void> => {
    const db = getDb();
    const now = new Date().toISOString();
    await db.from("oauth_authorization_requests").delete().lt("expires_at", now);
    await db.from("oauth_authorization_codes").delete().lt("expires_at", ago(60 * 60 * 1000));
    await db.from("oauth_tokens").update({ reissue_enc: null }).not("reissue_enc", "is", null).lt("rotated_at", ago(REFRESH_REUSE_GRACE_S * 1000));
    await db.from("oauth_tokens").delete().lt("expires_at", ago(7 * DAY));
    await db.from("oauth_tokens").delete().lt("revoked_at", ago(7 * DAY));
    await db.from("oauth_grants").delete().lt("revoked_at", ago(30 * DAY));
    await pruneUnusedDcrClients(DAY);
    await revokeOldServerGrants();
    await db.from("mcp_usage").delete().lt("day", ago(7 * DAY).slice(0, 10));
    await db.from("mcp_repeat_guard").delete().lt("at", ago(DAY));
};

/** Grants for /mcp/whatsapp, /mcp/crm and the like can no longer sign in: revoke them and their tokens. */
const revokeOldServerGrants = async (): Promise<void> => {
    const db = getDb();
    const { data } = await db.from("oauth_grants").select("id, resource").is("revoked_at", null).like("resource", "%/mcp/%");
    const old = ((data ?? []) as { id: string; resource: string }[]).filter((g) => /\/mcp\/[^/]+$/.test(g.resource)).map((g) => g.id);
    if (!old.length) return;
    const at = new Date().toISOString();
    await db.from("oauth_grants").update({ revoked_at: at }).in("id", old);
    await db.from("oauth_tokens").update({ revoked_at: at }).in("grant_id", old).is("revoked_at", null);
};

let timer: ReturnType<typeof setInterval> | null = null;

/** Hourly, and once shortly after start. The timer does not keep the process alive. */
export const startOAuthCleanup = (): void => {
    if (timer) return;
    const runIt = () => cleanupOAuth().catch((e) => log.error(`[OAuth] cleanup failed: ${e instanceof Error ? e.message : String(e)}`));
    const first = setTimeout(runIt, 30_000);
    first.unref?.();
    timer = setInterval(runIt, 60 * 60 * 1000);
    timer.unref?.();
};
