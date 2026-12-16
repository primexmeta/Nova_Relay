import { log } from "../../config";
import { insertAutoReplyLog, insertSupportTicket } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { extractIssue } from "./extractor";
import { normalizeSupportTicketsConfig, type SupportTicketsConfig } from "./config";

export * from "./config";

export const SUPPORT_TICKETS_KEY = "support_tickets";

export interface SupportTicketsAutomation { enabled: boolean; channel: Channel; config: SupportTicketsConfig }

export const loadSupportTicketsAutomation = async (): Promise<SupportTicketsAutomation> => {
    const row = await getAutomation(SUPPORT_TICKETS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeSupportTicketsConfig(row?.config) };
};

const activeOn = (a: SupportTicketsAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;
const draftKey = (chatId: string) => `awaiting_details:${chatId}`;

const matchesTrigger = (config: SupportTicketsConfig, body: string): boolean => {
    if (config.trigger === "always") return true;
    const lower = body.toLowerCase();
    return config.trigger_keywords.some((k) => k.trim() && lower.includes(k.trim().toLowerCase()));
};

const fileTicket = async (
    sender: ChatSender,
    chatId: string,
    contactName: string | undefined,
    config: SupportTicketsConfig,
    issueSummary: string | null,
    orderReference: string | null
) => {
    const ticketRef = await insertSupportTicket({ chatId, contactName: contactName ?? null, issueSummary, orderReference });
    const message = config.confirmation_message
        .replace(/\{\{name\}\}/g, contactName || "there")
        .replace(/\{\{ref\}\}/g, ticketRef ?? "—");
    await sender.sendText(chatId, message);
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: message });
};

export type TicketOutcome = "handled" | "not_handled";

/** Up to one follow-up round-trip, same shape as Booking requests: ask once for more detail if the first message is too vague, then file on the next message whatever it says. */
export const handleSupportTicket = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    contactName?: string,
    preloaded?: SupportTicketsAutomation
): Promise<TicketOutcome> => {
    const automation = preloaded ?? (await loadSupportTicketsAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return "not_handled";

    const awaitingDetails = await getAutomationState<{ awaiting: boolean }>(SUPPORT_TICKETS_KEY, draftKey(chatId));
    if (awaitingDetails?.awaiting) {
        await setAutomationState(SUPPORT_TICKETS_KEY, draftKey(chatId), {});
        await fileTicket(sender, chatId, contactName, config, body.trim(), null);
        log.info(`[SupportTickets] ${chatId}: filed from follow-up detail`);
        return "handled";
    }

    if (!matchesTrigger(config, body)) return "not_handled";
    const intent = await extractIssue(config, body, chatId);
    if (!intent?.is_issue) return "not_handled";

    if (!intent.is_detailed_enough) {
        await setAutomationState(SUPPORT_TICKETS_KEY, draftKey(chatId), { awaiting: true });
        await sender.sendText(chatId, config.ask_details_message);
    } else {
        await fileTicket(sender, chatId, contactName, config, intent.issue_summary ?? null, intent.order_reference ?? null);
    }
    log.info(`[SupportTickets] ${chatId}: new issue reported`);
    return "handled";
};
