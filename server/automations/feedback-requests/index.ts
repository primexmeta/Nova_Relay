import { db, log } from "../../config";
import {
    getPendingFeedbackRequest, getTicketsDueForFeedback, insertAutoReplyLog, recordFeedbackResponse,
} from "../../data";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { senderForChannel } from "../../channels";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { normalizeFeedbackRequestsConfig, type FeedbackRequestsConfig } from "./config";

export * from "./config";

export const FEEDBACK_REQUESTS_KEY = "feedback_requests";

export interface FeedbackRequestsAutomation { enabled: boolean; channel: Channel; config: FeedbackRequestsConfig }

export const loadFeedbackRequestsAutomation = async (): Promise<FeedbackRequestsAutomation> => {
    const row = await getAutomation(FEEDBACK_REQUESTS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeFeedbackRequestsConfig(row?.config) };
};

/** A rating question unanswered this long is closed as "skipped": later messages are ordinary messages again. */
export const FEEDBACK_ANSWER_WINDOW_MS = 3 * 86_400_000;

/**
 * Claims the ticket's one feedback row before anything is sent. The (source_type, source_id) unique key makes a
 * second claim fail, so a ticket is asked at most once even if a tick is repeated. false = already claimed.
 */
const claimFeedback = async (ticket: { id: string; chat_id: string; contact_name: string | null }, status: "pending" | "skipped"): Promise<string | null> => {
    const { data, error } = await db
        .from("wa_feedback_requests")
        .insert({ chat_id: ticket.chat_id, contact_name: ticket.contact_name, source_type: "ticket", source_id: ticket.id, status })
        .select("id")
        .single();
    if (error || !data) {
        if (error) log.error(`[FeedbackRequests] claim ticket ${ticket.id}: ${error.message}`);
        return null;
    }
    return (data as { id: string }).id;
};

/** Runs once a minute from the ticker: asks for a rating on any newly-resolved ticket. */
export const tickFeedbackRequests = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadFeedbackRequestsAutomation();
    if (!enabled) return;
    const sender = await senderForChannel(channel);
    if (!sender) return;

    const cutoff = new Date(now.getTime() - config.after_hours * 3_600_000).toISOString();
    const due = await getTicketsDueForFeedback(cutoff);
    for (const ticket of due) {
        // never asked: record it as skipped so it stops coming back (and stops filling the 50-row due window)
        if (isExcludedNumber(ticket.chat_id, config.excluded_numbers) || (await isOptedOut(ticket.chat_id))) {
            await claimFeedback(ticket, "skipped");
            continue;
        }
        const claimId = await claimFeedback(ticket, "pending");
        if (!claimId) continue;
        try {
            const message = config.question_message.replace(/\{\{ref\}\}/g, ticket.ref);
            try {
                await sender.sendText(ticket.chat_id, message);
            } catch (e) {
                // not sent (e.g. WhatsApp dropped mid-tick): release the claim so the next tick tries again
                await db.from("wa_feedback_requests").delete().eq("id", claimId);
                throw e;
            }
            await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: ticket.chat_id, reply_type: "scheduled", trigger_text: null, reply_text: message });
            log.info(`[FeedbackRequests] asked for feedback on ticket ${ticket.ref}`);
        } catch (e) {
            log.error(`[FeedbackRequests] ticket ${ticket.ref}: ${e instanceof Error ? e.message : e}`);
        }
    }
};

/** A plain 1-5 digit anywhere in the message; anything else in the message is kept as the comment. */
const parseRating = (body: string): { rating: number | null; comment: string | null } => {
    const match = body.match(/\b([1-5])\b/);
    const rating = match ? Number(match[1]) : null;
    const comment = (rating ? body.replace(match![0], "") : body).trim() || null;
    return { rating, comment };
};

export type FeedbackOutcome = "handled" | "not_handled";

/** If this chat has a pending feedback question, this message is read as the answer -- not passed to any other automation. */
export const handleFeedbackResponse = async (sender: ChatSender, chatId: string, body: string): Promise<FeedbackOutcome> => {
    const automation = await loadFeedbackRequestsAutomation();
    if (!automation.enabled || automation.channel !== sender.channel) return "not_handled";

    const pending = await getPendingFeedbackRequest(chatId);
    if (!pending) return "not_handled";
    if (Date.now() - Date.parse(pending.created_at) > FEEDBACK_ANSWER_WINDOW_MS) {
        // they never answered: close it, and let this message go to the other automations
        await db.from("wa_feedback_requests").update({ status: "skipped" }).eq("id", pending.id).eq("status", "pending");
        return "not_handled";
    }
    if (!body.trim()) return "not_handled";

    const { rating, comment } = parseRating(body);
    await recordFeedbackResponse(pending.id, rating, comment);
    await sender.sendText(chatId, automation.config.thank_you_message);
    await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "command", trigger_text: body, reply_text: automation.config.thank_you_message });
    log.info(`[FeedbackRequests] ${chatId}: responded${rating ? ` (${rating}/5)` : ""}`);
    return "handled";
};
