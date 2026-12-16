import { log } from "../../config";
import { insertAutoReplyLog } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { isWithinBusinessHours, summarizeHours } from "./engine";
import { normalizeBusinessHoursConfig, type BusinessHoursConfig } from "./config";

export * from "./config";
export * from "./engine";

export const BUSINESS_HOURS_KEY = "business_hours";

export interface BusinessHoursAutomation { enabled: boolean; channel: Channel; config: BusinessHoursConfig }

export const loadBusinessHoursAutomation = async (): Promise<BusinessHoursAutomation> => {
    const row = await getAutomation(BUSINESS_HOURS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeBusinessHoursConfig(row?.config) };
};

const activeOn = (a: BusinessHoursAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;
const sentKey = (chatId: string) => `sent:${chatId}`;

export type BusinessHoursOutcome = "blocked" | "open";

/**
 * "blocked" means outside hours and the away message was (or recently was) sent -- the
 * processor must stop right there, same as a handled command. "open" means proceed normally.
 */
export const handleBusinessHours = async (
    sender: ChatSender,
    chatId: string,
    name?: string,
    preloaded?: BusinessHoursAutomation
): Promise<BusinessHoursOutcome> => {
    const automation = preloaded ?? (await loadBusinessHoursAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return "open";
    if (isWithinBusinessHours(config, new Date())) return "open";

    const sent = await getAutomationState<{ at: number }>(BUSINESS_HOURS_KEY, sentKey(chatId));
    if (sent && Date.now() - sent.at < config.cooldown_hours * 3_600_000) return "blocked";

    const message = config.away_message.replace(/\{\{hours\}\}/g, summarizeHours(config));
    await sender.sendText(chatId, message);
    await setAutomationState(BUSINESS_HOURS_KEY, sentKey(chatId), { at: Date.now() });
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "business_hours", trigger_text: null, reply_text: message });
    log.info(`[BusinessHours] ${chatId}: away message sent`);
    return "blocked";
};
