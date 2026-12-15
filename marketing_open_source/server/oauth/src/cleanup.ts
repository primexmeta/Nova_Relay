// Removes what OAuth no longer needs: expired requests and codes, tokens dead for a week, sealed refresh answers past
// their 60-second grace, long-revoked grants, and DCR apps never approved within a day.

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
