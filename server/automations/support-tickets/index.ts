import { db, log } from "../../config";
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

/** A "tell me more" question left unanswered this long no longer owns the chat. */
export const AWAITING_TTL_MS = 24 * 3_600_000;

/** This chat already has a ticket being worked on: a new complaint message is part of it, not a new ticket. */
const hasOpenTicket = async (chatId: string): Promise<boolean> => {
    const { data } = await db.from("wa_support_tickets").select("id").eq("chat_id", chatId).in("status", ["open", "in_progress"]).limit(1);
    return (data ?? []).length > 0;
};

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
    // not saved (already logged by insertSupportTicket): don't tell the customer it was logged
    if (!ticketRef) return false;
    const message = config.confirmation_message
        .replace(/\{\{name\}\}/g, contactName || "there")
        .replace(/\{\{ref\}\}/g, ticketRef ?? "—");
    await sender.sendText(chatId, message);
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: null, reply_text: message });
    return true;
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

    const awaitingDetails = await getAutomationState<{ awaiting: boolean; at?: number }>(SUPPORT_TICKETS_KEY, draftKey(chatId));
    if (awaitingDetails?.awaiting) {
        // a question asked long ago (never answered) is dropped; so are ones saved before `at` existed
        const live = typeof awaitingDetails.at === "number" && Date.now() - awaitingDetails.at < AWAITING_TTL_MS;
        const detail = body.trim();
        if (live && !detail) return "not_handled"; // nothing to file yet: keep waiting for the detail
        await setAutomationState(SUPPORT_TICKETS_KEY, draftKey(chatId), {});
        if (live) {
            const filed = await fileTicket(sender, chatId, contactName, config, detail, null);
            log.info(`[SupportTickets] ${chatId}: ${filed ? "filed from follow-up detail" : "could not file the ticket"}`);
            return filed ? "handled" : "not_handled";
        }
    }

    if (!matchesTrigger(config, body)) return "not_handled";
    // one ticket per problem: while this chat has an open ticket, more messages about it don't open new ones
    if (await hasOpenTicket(chatId)) return "not_handled";
    const intent = await extractIssue(config, body, chatId);
    if (intent?.is_issue !== true) return "not_handled";

    const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
    if (intent.is_detailed_enough !== true) {
        await setAutomationState(SUPPORT_TICKETS_KEY, draftKey(chatId), { awaiting: true, at: Date.now() });
        await sender.sendText(chatId, config.ask_details_message);
        await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: body.slice(0, 500), reply_text: config.ask_details_message });
    } else {
        const filed = await fileTicket(sender, chatId, contactName, config, text(intent.issue_summary) ?? body.trim(), text(intent.order_reference));
        if (!filed) return "not_handled";
    }
    log.info(`[SupportTickets] ${chatId}: new issue reported`);
    return "handled";
};
