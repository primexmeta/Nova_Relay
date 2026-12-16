import { log } from "../../config";
import { getDormantContacts, insertAutoReplyLog } from "../../data";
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
const sentKey = (chatId: string) => `sent:${chatId}`;

/**
 * Runs once a minute from the ticker but only actually scans roughly once a day: finds
 * contacts dormant longer than inactive_after_days, sends each a single win-back message,
 * then won't message that same contact again until cooldown_days has passed.
 */
export const tickReEngagement = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadReEngagementAutomation();
    if (!enabled) return;

    const lastScan = await getAutomationState<{ at: number }>(RE_ENGAGEMENT_KEY, SCAN_STATE_KEY);
    if (lastScan && now.getTime() - lastScan.at < SCAN_INTERVAL_MS) return;
    await setAutomationState(RE_ENGAGEMENT_KEY, SCAN_STATE_KEY, { at: now.getTime() });

    const sender = await senderForChannel(channel);
    if (!sender) return;

    const cutoff = new Date(now.getTime() - config.inactive_after_days * 86_400_000).toISOString();
    const dormant = await getDormantContacts(cutoff);
    log.info(`[ReEngagement] scan: ${dormant.length} contact(s) dormant ${config.inactive_after_days}+ days`);

    let sent = 0;
    for (const contact of dormant) {
        if (isExcludedNumber(contact.chat_id, config.excluded_numbers)) continue;
        if (await isOptedOut(contact.chat_id)) continue;

        const lastSent = await getAutomationState<{ at: number }>(RE_ENGAGEMENT_KEY, sentKey(contact.chat_id));
        if (lastSent && now.getTime() - lastSent.at < config.cooldown_days * 86_400_000) continue;

        try {
            if (sent > 0) await new Promise((r) => setTimeout(r, SEND_GAP_MS));
            await sender.sendText(contact.chat_id, config.message);
            await setAutomationState(RE_ENGAGEMENT_KEY, sentKey(contact.chat_id), { at: now.getTime() });
            await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: contact.chat_id, reply_type: "re_engagement", reply_text: config.message });
            sent += 1;
        } catch (e) {
            log.error(`[ReEngagement] ${contact.chat_id}: ${e instanceof Error ? e.message : e}`);
        }
    }
    if (sent) log.info(`[ReEngagement] sent ${sent} win-back message(s)`);
};
