import { log } from "../../config";
import { getWeeklyDigestStats, insertAutoReplyLog } from "../../data";
import { senderForChannel } from "../../channels";
import type { Channel } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isDue, type Schedule } from "../lib/schedule";
import { zonedNow } from "../lib/time";
import { normalizeWeeklyDigestConfig, type WeeklyDigestConfig } from "./config";

export * from "./config";

export const WEEKLY_DIGEST_KEY = "weekly_digest";

export interface WeeklyDigestAutomation { enabled: boolean; channel: Channel; config: WeeklyDigestConfig }

export const loadWeeklyDigestAutomation = async (): Promise<WeeklyDigestAutomation> => {
    const row = await getAutomation(WEEKLY_DIGEST_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeWeeklyDigestConfig(row?.config) };
};

/** "919876543210", "+91 98765 43210" -> "919876543210@c.us"; too short -> null */
const recipientChatId = (n: string): string | null => {
    const digits = n.replace(/\D/g, "");
    return digits.length >= 8 ? `${digits}@c.us` : null;
};

const LAST_SENT_KEY = "last_sent_slot";

const renderDigest = (stats: Awaited<ReturnType<typeof getWeeklyDigestStats>>, sections: WeeklyDigestConfig["sections"]): string => {
    const lines = ["📊 *Weekly digest*", "Last 7 days:", ""];
    if (sections.leads) lines.push(`🧲 Leads: *${stats.leads}*`);
    if (sections.bookings) lines.push(`📅 Booking requests: *${stats.bookings}*`);
    if (sections.tickets) lines.push(`🎫 Support tickets: *${stats.tickets_opened}* opened, *${stats.tickets_resolved}* resolved`);
    if (sections.sentiment) {
        const { positive, neutral, negative } = stats.sentiment;
        const total = positive + neutral + negative;
        lines.push(`💬 Sentiment: ${total ? `${positive} positive, ${neutral} neutral, ${negative} negative` : "no tagged conversations"}`);
    }
    return lines.join("\n");
};

/** Runs once a minute from the ticker; actually sends only on the configured day+time, once per slot. */
export const tickWeeklyDigest = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadWeeklyDigestAutomation();
    const chatId = recipientChatId(config.recipient);
    if (!enabled || !chatId) return;

    const z = zonedNow(now, config.timezone);
    const lastSlot = await getAutomationState<{ date: string }>(WEEKLY_DIGEST_KEY, LAST_SENT_KEY);
    if (!isDue(config.schedule as Schedule, z, lastSlot?.date)) return;

    const sender = await senderForChannel(channel);
    if (!sender) return;

    try {
        const since = new Date(now.getTime() - 7 * 86_400_000).toISOString();
        const stats = await getWeeklyDigestStats(since);
        const message = renderDigest(stats, config.sections);
        await sender.sendText(chatId, message);
        await setAutomationState(WEEKLY_DIGEST_KEY, LAST_SENT_KEY, { date: z.date });
        await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "digest", reply_text: message });
        log.info(`[WeeklyDigest] sent to ${chatId}`);
    } catch (e) {
        log.error(`[WeeklyDigest] ${e instanceof Error ? e.message : e}`);
    }
};
