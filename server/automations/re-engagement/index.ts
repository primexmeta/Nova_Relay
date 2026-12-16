import { db, log } from "../../config";
import { insertAutoReplyLog } from "../../data";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { senderForChannel } from "../../channels";
import type { Channel } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { normalizeReEngagementConfig, type ReEngagementConfig } from "./config";

export * from "./config";

export const RE_ENGAGEMENT_KEY = "re_engagement";

export interface ReEngagementAutomation { enabled: boolean; channel: Channel; config: ReEngagementConfig }

export const loadReEngagementAutomation = async (): Promise<ReEngagementAutomation> => {
    const row = await getAutomation(RE_ENGAGEMENT_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeReEngagementConfig(row?.config) };
};

const SCAN_STATE_KEY = "last_scan";
const SCAN_INTERVAL_MS = 20 * 3_600_000; // once-ish daily, not tied to an exact clock time
const SEND_GAP_MS = 5_000;
/** Sends per ticker minute. With the gap this keeps a tick well under a minute, so the other time-based automations keep running. */
export const MAX_SENDS_PER_TICK = 8;
const PAGE_SIZE = 200;
const sentKey = (chatId: string) => `sent:${chatId}`;

/** A scan round: started at `at`, walked the dormant list (oldest first) up to `cursor`; `done` once it reached the end. */
interface ScanState {
    at: number;
    done?: boolean;
    /** last_inbound_at of the last contact handled */
    cursor?: string | null;
    /** chats with exactly that last_inbound_at already handled (ties) */
    cursor_ids?: string[];
}

/** One-to-one chats only: the dormant view also holds groups, status@broadcast, channels... which must never get this message. */
const isPersonalChat = (chatId: string) => /@(c\.us|lid|s\.whatsapp\.net)$/.test(chatId);

/** Contacts dormant since before `cutoff`, oldest first, starting at `cursor` (inclusive; ties are filtered by the caller). */
const dormantPage = async (cutoff: string, cursor: string | null | undefined): Promise<Array<{ chat_id: string; last_inbound_at: string }>> => {
    let q = db.from("wa_contact_last_inbound").select("chat_id, last_inbound_at").lt("last_inbound_at", cutoff);
    if (cursor) q = q.gte("last_inbound_at", cursor);
    const { data, error } = await q.order("last_inbound_at", { ascending: true }).order("chat_id", { ascending: true }).limit(PAGE_SIZE);
    if (error) {
        log.error(`[ReEngagement] dormant contacts: ${error.message}`);
        return [];
    }
    return (data ?? []) as Array<{ chat_id: string; last_inbound_at: string }>;
};

/** Test seam: the pause between two sends. */
export const reEngagementTiming = { sleep: (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) };

/**
 * Runs once a minute from the ticker. Roughly once a day it starts a scan round: walks every contact dormant longer
 * than inactive_after_days (oldest first) and sends each a single win-back message, then won't message that same
 * contact again until cooldown_days has passed. A round sends at most MAX_SENDS_PER_TICK per minute and continues
 * on the next tick from where it stopped (also after a restart), so a long list never blocks the ticker, and
 * contacts skipped (opted out, excluded, in cooldown) never hide the ones behind them.
 * While WhatsApp is not connected nothing is consumed: the round waits.
 */
export const tickReEngagement = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadReEngagementAutomation();
    if (!enabled) return;

    const saved = await getAutomationState<ScanState>(RE_ENGAGEMENT_KEY, SCAN_STATE_KEY);
    // rows written before rounds existed ({ at } only) count as a finished round
    const finished = !saved || saved.done !== false;
    if (finished && saved && now.getTime() - saved.at < SCAN_INTERVAL_MS) return;

    const sender = await senderForChannel(channel);
    if (!sender) return; // not connected: try again next minute, nothing marked

    const state: ScanState = finished ? { at: now.getTime(), done: false, cursor: null, cursor_ids: [] } : { ...saved!, cursor_ids: saved!.cursor_ids ?? [] };
    // the cutoff is fixed by the round's start, so the list doesn't shift under the cursor
    const cutoff = new Date(state.at - config.inactive_after_days * 86_400_000).toISOString();

    let sent = 0;
    let reachedEnd = false;
    let cursor = state.cursor ?? null;
    let cursorIds = new Set(state.cursor_ids ?? []);
    outer: while (sent < MAX_SENDS_PER_TICK) {
        const page = await dormantPage(cutoff, cursor);
        const fresh = page.filter((c) => !(c.last_inbound_at === cursor && cursorIds.has(c.chat_id)));
        if (!fresh.length) {
            reachedEnd = true;
            break;
        }
        for (const contact of fresh) {
            if (sent >= MAX_SENDS_PER_TICK) break outer;
            // move the cursor past this contact first: whatever happens below, it is handled once per round
            if (contact.last_inbound_at !== cursor) {
                cursor = contact.last_inbound_at;
                cursorIds = new Set();
            }
            cursorIds.add(contact.chat_id);

            if (!isPersonalChat(contact.chat_id)) continue;
            if (isExcludedNumber(contact.chat_id, config.excluded_numbers)) continue;
            if (await isOptedOut(contact.chat_id)) continue;
            const lastSent = await getAutomationState<{ at: number }>(RE_ENGAGEMENT_KEY, sentKey(contact.chat_id));
            if (lastSent && now.getTime() - lastSent.at < config.cooldown_days * 86_400_000) continue;

            try {
                if (sent > 0) await reEngagementTiming.sleep(SEND_GAP_MS);
                await sender.sendText(contact.chat_id, config.message);
                await setAutomationState(RE_ENGAGEMENT_KEY, sentKey(contact.chat_id), { at: now.getTime() });
                await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: contact.chat_id, reply_type: "re_engagement", reply_text: config.message });
                sent += 1;
            } catch (e) {
                log.error(`[ReEngagement] ${contact.chat_id}: ${e instanceof Error ? e.message : e}`);
            }
        }
        if (page.length < PAGE_SIZE) {
            // whole tail read; done unless we stopped early on the send budget (checked by the loop condition)
            if (sent < MAX_SENDS_PER_TICK) reachedEnd = true;
            break;
        }
    }

    await setAutomationState(RE_ENGAGEMENT_KEY, SCAN_STATE_KEY, reachedEnd
        ? { at: state.at, done: true } satisfies ScanState
        : { at: state.at, done: false, cursor, cursor_ids: [...cursorIds] } satisfies ScanState);
    if (sent) log.info(`[ReEngagement] sent ${sent} win-back message(s)${reachedEnd ? "; round finished" : "; continuing next minute"}`);
};
