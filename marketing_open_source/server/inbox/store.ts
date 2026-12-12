// WhatsApp inbox persistence: wa_conversations + wa_messages (migration 00015).
// Every write to these tables goes through here; the dashboard only reads.

import { supabaseAdmin as supabase, log } from "../config";
import { digitsOf, type Channel } from "../channels/types";

export type Direction = "in" | "out";
export type MessageType = "text" | "image" | "video" | "audio" | "document" | "sticker" | "location" | "other";
export type MessageStatus = "received" | "pending" | "sent" | "delivered" | "read" | "failed";

export interface ConversationRow {
    id: string;
    channel: Channel;
    chat_id: string;
    phone: string;
    name: string | null;
    last_message_text: string | null;
    last_message_at: string | null;
    last_message_direction: Direction | null;
    unread_count: number;
    status: "open" | "closed";
    labels: string[];
    blocked: boolean;
}

export interface MessageRow {
    id: string;
    conversation_id: string;
    channel: Channel;
    chat_id: string;
    direction: Direction;
    type: MessageType;
    body: string | null;
    media_url: string | null;
    media_mime: string | null;
    status: MessageStatus;
    wa_message_id: string | null;
    client_ref: string | null;
    sender_name: string | null;
    error: string | null;
    created_at: string;
}

export interface NewMessage {
    channel: Channel;
    chatId: string;
    direction: Direction;
    type?: MessageType;
    body?: string | null;
    mediaUrl?: string | null;
    mediaMime?: string | null;
    status?: MessageStatus;
    waMessageId?: string | null;
    clientRef?: string | null;
    senderName?: string | null;
    /** unix seconds; defaults to now */
    timestamp?: number;
    /** contact display name, used to fill the conversation name when we don't have one */
    contactName?: string | null;
    /** the contact's real phone number (digits), when the chat id is a private @lid id */
    phone?: string | null;
}

const CONV_COLS = "id, channel, chat_id, phone, name, last_message_text, last_message_at, last_message_direction, unread_count, status, labels, blocked";
const MSG_COLS = "id, conversation_id, channel, chat_id, direction, type, body, media_url, media_mime, status, wa_message_id, client_ref, sender_name, error, created_at";

/** The conversation for a contact on a channel, created on first contact. */
export const ensureConversation = async (channel: Channel, chatId: string, name?: string | null, phone?: string | null): Promise<ConversationRow | null> => {
    // An @lid chat id is WhatsApp's private id, not a phone number: only store a number we actually know, and never
    // overwrite a known number with nothing.
    const knownPhone = phone ? digitsOf(phone) : chatId.endsWith("@c.us") ? digitsOf(chatId) : null;
    const { data, error } = await supabase
        .from("wa_conversations")
        .upsert(
            { channel, chat_id: chatId, ...(knownPhone ? { phone: knownPhone } : {}), ...(name ? { name } : {}) },
            { onConflict: "channel,chat_id", ignoreDuplicates: false },
        )
        .select(CONV_COLS)
        .single();
    if (error) {
        log.error(`[Inbox] ensureConversation ${channel}/${chatId}: ${error.message}`);
        return null;
    }
    return data as ConversationRow;
};

/**
 * Stores a message. Duplicates by WhatsApp message id are ignored (the web channel
 * reports our own sends twice: once from the send call, once as a message_create event).
 */
export const insertMessage = async (m: NewMessage, opts: { merge?: boolean } = {}): Promise<MessageRow | null> => {
    const conv = await ensureConversation(m.channel, m.chatId, m.contactName ?? null, m.phone ?? null);
    if (!conv) return null;
    const row = {
        conversation_id: conv.id,
        channel: m.channel,
        chat_id: m.chatId,
        direction: m.direction,
        type: m.type ?? "text",
        body: m.body ?? null,
        media_url: m.mediaUrl ?? null,
        media_mime: m.mediaMime ?? null,
        status: m.status ?? (m.direction === "in" ? "received" : "sent"),
        wa_message_id: m.waMessageId ?? null,
        client_ref: m.clientRef ?? null,
        sender_name: m.senderName ?? null,
        created_at: new Date((m.timestamp ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    };
    // merge: the row may already exist from the channel's own echo (e.g. an earlier send);
    // then we only want to attach client_ref / status to it, not overwrite its created_at
    const { created_at, ...rowWithoutCreatedAt } = row;
    const { data, error } = await supabase
        .from("wa_messages")
        .upsert(opts.merge ? rowWithoutCreatedAt : row, { onConflict: "wa_message_id", ignoreDuplicates: !opts.merge })
        .select(MSG_COLS)
        .maybeSingle();
    if (error) {
        // a null wa_message_id can't conflict; anything else is a real failure
        log.error(`[Inbox] insertMessage ${m.channel}/${m.chatId}: ${error.message}`);
        return null;
    }
    return (data as MessageRow | null) ?? null;
};

/** Delivery/read receipts for our own messages. Never moves a status backwards. */
export const updateMessageStatus = async (waMessageId: string, status: MessageStatus, error?: string): Promise<void> => {
    const rank: Record<MessageStatus, number> = { received: 0, pending: 1, sent: 2, delivered: 3, read: 4, failed: 5 };
    const { data } = await supabase.from("wa_messages").select("id, status").eq("wa_message_id", waMessageId).maybeSingle();
    if (!data) return;
    if (rank[(data.status as MessageStatus) ?? "pending"] >= rank[status] && status !== "failed") return;
    const { error: e } = await supabase.from("wa_messages").update({ status, ...(error ? { error } : {}) }).eq("id", data.id);
    if (e) log.error(`[Inbox] updateMessageStatus ${waMessageId}: ${e.message}`);
};

export const markConversationRead = async (conversationId: string): Promise<ConversationRow | null> => {
    const { data, error } = await supabase
        .from("wa_conversations")
        .update({ unread_count: 0 })
        .eq("id", conversationId)
        .select(CONV_COLS)
        .maybeSingle();
    if (error) log.error(`[Inbox] markConversationRead ${conversationId}: ${error.message}`);
    return (data as ConversationRow | null) ?? null;
};

export const getConversation = async (id: string): Promise<ConversationRow | null> => {
    const { data } = await supabase.from("wa_conversations").select(CONV_COLS).eq("id", id).maybeSingle();
    return (data as ConversationRow | null) ?? null;
};

/** Newest incoming message id of a conversation, for "mark as read" on the channel. */
export const lastIncomingMessageId = async (conversationId: string): Promise<string | null> => {
    const { data } = await supabase
        .from("wa_messages")
        .select("wa_message_id")
        .eq("conversation_id", conversationId)
        .eq("direction", "in")
        .not("wa_message_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    return data?.wa_message_id ?? null;
};

/** Dashboard edits on a conversation (name, blocked flag, open/closed). */
export const patchConversation = async (id: string, patch: { name?: string | null; blocked?: boolean; status?: "open" | "closed"; unread_count?: number }): Promise<ConversationRow | null> => {
    const { data, error } = await supabase.from("wa_conversations").update(patch).eq("id", id).select(CONV_COLS).maybeSingle();
    if (error) log.error(`[Inbox] patchConversation ${id}: ${error.message}`);
    return (data as ConversationRow | null) ?? null;
};

export const setConversationName = async (channel: Channel, chatId: string, name: string): Promise<void> => {
    await supabase.from("wa_conversations").update({ name }).eq("channel", channel).eq("chat_id", chatId).is("name", null);
};


/** Attach a downloaded file to a stored message (by its WhatsApp id). */
export const setMessageMedia = async (waMessageId: string, mediaUrl: string, mediaMime: string | null, kind: MessageType): Promise<void> => {
    const db = supabase.from("wa_messages");
    const { error } = await db.update({ media_url: mediaUrl, media_mime: mediaMime }).eq("wa_message_id", waMessageId);
    if (error) log.error(`[Inbox] setMessageMedia ${waMessageId}: ${error.message}`);
    // A business message with a picture under its text was stored as text: now that the file is here, show it as one
    await supabase.from("wa_messages").update({ type: kind }).eq("wa_message_id", waMessageId).in("type", ["text", "other"]);
};
