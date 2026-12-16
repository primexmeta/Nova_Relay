import type { Client, Message } from "whatsapp-web.js";
import { isOptedOut as sharedIsOptedOut } from "../../../data/src/optOuts/optOuts";
import { createCounter } from "../../../config/src/rateLimit";
import { errResult, type ServiceError } from "../../../config/src/apiResult";
import { conversationByChatId, insertMessage, type ConversationRow, type MessageRow, type Quote } from "../../../inbox";

// Shared pieces for the WhatsApp MCP tools that send at once (D12, F6):
// one rate limit for all of them, the opt-out check (F25, D16), and writing what was sent into the dashboard inbox.

/** Immediate sends (reply, forward, poll, location, contact card, group send): 20 a minute in total. */
const IMMEDIATE_MAX_PER_MINUTE = 20;
const immediateSends = createCounter({ windowMs: 60_000, max: IMMEDIATE_MAX_PER_MINUTE });

/** Counts one immediate send; returns an error result when over the limit, else null. */
export const takeSendSlot = (): ServiceError | null => {
    const wait = immediateSends.hit("wa_immediate");
    return wait
        ? errResult("rate_limited", `Too many immediate WhatsApp sends (${IMMEDIATE_MAX_PER_MINUTE} a minute). Try again in ${wait} seconds.`)
        : null;
};

export const isGroupId = (chatId: string): boolean => chatId.endsWith("@g.us");

/**
 * The one opt-out rule (F25, D16), from the shared service. A private @lid id carries no number,
 * so the number the inbox knows for it is checked as well. Groups are never opted out.
 */
export const isOptedOut = async (chatId: string): Promise<boolean> => {
    if (isGroupId(chatId)) return false;
    if (await sharedIsOptedOut(chatId)) return true;
    if (!chatId.endsWith("@lid")) return false;
    const conv = await conversationByChatId(chatId).catch(() => null);
    return conv?.phone ? sharedIsOptedOut(conv.phone) : false;
};

/** Checks before sending to a chat right now: opt-out, blocked in the inbox, rate limit. Null when the send may go. */
export const checkImmediateSend = async (chatId: string): Promise<ServiceError | null> => {
    if (await isOptedOut(chatId)) return errResult("forbidden", `${chatId} has opted out. Nothing was sent.`);
    const conv = await conversationByChatId(chatId);
    if (conv?.blocked) return errResult("conflict", `${chatId} is blocked. Unblock it to send.`);
    return takeSendSlot();
};

/** The chat a message belongs to. */
export const chatIdOfMessage = (msg: Message): string => {
    const remote = (msg.id as unknown as { remote?: string | { _serialized?: string } })?.remote;
    if (typeof remote === "string" && remote) return remote;
    if (remote && typeof remote === "object" && remote._serialized) return remote._serialized;
    return msg.fromMe ? msg.to : msg.from;
};

export const waIdOf = (msg: { id?: { _serialized?: string } } | null | undefined): string | null => msg?.id?._serialized ?? null;

/** Store a message we just sent in the dashboard inbox (same as the REST inbox routes do). Never throws. */
export const recordSent = async (
    chatId: string,
    sent: Message | null | undefined,
    body: string | null,
    extra: { quote?: Quote | null; type?: "text" | "location" } = {}
): Promise<MessageRow | null> => {
    try {
        return await insertMessage(
            { channel: "web", chatId, direction: "out", type: extra.type ?? "text", body, status: "sent", waMessageId: waIdOf(sent), quote: extra.quote ?? null },
            { merge: true }
        );
    } catch {
        return null;
    }
};

/** The inbox conversation for a chat, or null. Never throws. */
export const inboxConversation = async (chatId: string): Promise<ConversationRow | null> => {
    try {
        return await conversationByChatId(chatId);
    } catch {
        return null;
    }
};

/** Live client message, or a not_found error. */
export const liveMessage = async (client: Client, messageId: string): Promise<Message | ServiceError> => {
    const msg = await client.getMessageById(messageId).catch(() => null);
    return msg ?? errResult("not_found", `WhatsApp has no message with id ${messageId}`);
};

export const isMessage = (value: Message | ServiceError): value is Message => !("error" in value && typeof (value as ServiceError).error === "string");
