// WhatsApp inbox persistence: wa_conversations + wa_messages (migration 00015).
// Every write to these tables goes through here; the dashboard only reads.

import { db, log } from "../config";
import { digitsOf, type Channel } from "../channels/types";
import { looksLikeBase64 } from "../../lib/inbox/message-text";
import { addChatToGeneral } from "../data/src/audiences/general";

export type Direction = "in" | "out";
export type MessageType = "text" | "image" | "video" | "audio" | "document" | "sticker" | "location" | "other";
export type MessageStatus = "received" | "pending" | "sent" | "delivered" | "read" | "failed";

export interface ConversationRow {
    id: string;
    channel: Channel;
    chat_id: string;
    phone: string | null;
    name: string | null;
    push_name: string | null;
    custom_name: string | null;
    last_message_text: string | null;
    last_message_at: string | null;
    last_message_direction: Direction | null;
    unread_count: number;
    status: "open" | "closed";
    labels: string[];
    blocked: boolean;
    avatar_url: string | null;
    avatar_source: string | null;
    avatar_checked_at: string | null;
    about: string | null;
    about_set_at: string | null;
    is_business: boolean;
    business_profile: Record<string, unknown> | null;
    pinned: boolean;
    archived: boolean;
    muted_until: string | null;
    is_group: boolean;
    participants_count: number | null;
    group_description: string | null;
    is_self: boolean;
    favorite: boolean;
    last_message_status: string | null;
    last_message_sender: string | null;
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
    sender_id: string | null;
    error: string | null;
    media_name: string | null;
    media_size: number | null;
    is_voice: boolean;
    quoted_wa_id: string | null;
    quoted_body: string | null;
    quoted_type: string | null;
    quoted_from_me: boolean | null;
    reactions: Record<string, string>;
    edited_at: string | null;
    starred: boolean;
    deleted_at: string | null;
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
    /** in a group: the sender's WhatsApp id */
    senderId?: string | null;
    /** unix seconds; defaults to now */
    timestamp?: number;
    /** contact display name, used to fill the conversation name when we don't have one */
    contactName?: string | null;
    /** the contact's real phone number (digits), when the chat id is a private @lid id */
    phone?: string | null;
    mediaName?: string | null;
    mediaSize?: number | null;
    isVoice?: boolean;
    quote?: Quote | null;
    /** already deleted for everyone when we first see it */
    deleted?: boolean;
    starred?: boolean;
}

/** What a reply quotes: the original's WhatsApp id and a copy of what it said. */
export interface Quote {
    waId: string | null;
    body: string | null;
    type: string | null;
    fromMe: boolean | null;
}

const CONV_COLS = "id, channel, chat_id, phone, name, push_name, custom_name, last_message_text, last_message_at, last_message_direction, unread_count, status, labels, blocked, avatar_url, avatar_source, avatar_checked_at, about, about_set_at, is_business, business_profile, pinned, archived, muted_until, is_group, participants_count, group_description, is_self, favorite, last_message_status, last_message_sender";
const MSG_COLS = "id, conversation_id, channel, chat_id, direction, type, body, media_url, media_mime, status, wa_message_id, client_ref, sender_name, sender_id, error, media_name, media_size, is_voice, quoted_wa_id, quoted_body, quoted_type, quoted_from_me, reactions, edited_at, starred, deleted_at, created_at";

/** The conversation for a contact on a channel, created on first contact. */
const chatExists = async (channel: Channel, chatId: string) => {
    const { data } = await db.from("wa_conversations").select("id").eq("channel", channel).eq("chat_id", chatId).maybeSingle();
    return !!data;
};

/** Names WhatsApp reports for a contact. A name that is only a phone number is not a name. */
export interface ContactNames {
    /** saved in the phone's contacts, or a business's verified name */
    name?: string | null;
    /** the person's own WhatsApp profile name */
    pushName?: string | null;
    /** typed by the owner in the dashboard */
    customName?: string | null;
}

export const realName = (n: string | null | undefined): string | null => {
    const t = n?.trim();
    return t && !/^[+\d\s()-]+$/.test(t) ? t.slice(0, 120) : null;
};

export const ensureConversation = async (channel: Channel, chatId: string, who: ContactNames = {}, phone?: string | null): Promise<ConversationRow | null> => {
    // An @lid chat id is WhatsApp's private id, not a phone number: only store a number we actually know, and never
    // overwrite a known number with nothing.
    const isGroup = chatId.endsWith("@g.us");
    const knownPhone = isGroup ? null : phone ? digitsOf(phone) : chatId.endsWith("@c.us") ? digitsOf(chatId) : null;
    // One person, one chat: WhatsApp may address the same contact by number (@c.us) or by private id (@lid). When we
    // already have a chat for this number under the other id, use it (the private-id one first, as WhatsApp does).
    if (knownPhone) {
        const { data: same } = await db.from("wa_conversations").select(CONV_COLS)
            .eq("channel", channel).eq("phone", knownPhone).neq("chat_id", chatId)
            .order("chat_id", { ascending: false }).limit(5);
        const existing = ((same ?? []) as ConversationRow[]).sort((a, b) => Number(b.chat_id.endsWith("@lid")) - Number(a.chat_id.endsWith("@lid")))[0];
        if (existing && !(await chatExists(channel, chatId))) {
            const patch: Record<string, string> = {};
            if (realName(who.name) && !existing.name) patch.name = realName(who.name)!;
            if (realName(who.pushName) && realName(who.pushName) !== existing.push_name) patch.push_name = realName(who.pushName)!;
            if (realName(who.customName)) patch.custom_name = realName(who.customName)!;
            if (!Object.keys(patch).length) return existing;
            const { data: updated } = await db.from("wa_conversations").update(patch).eq("id", existing.id).select(CONV_COLS).maybeSingle();
            return (updated as ConversationRow | null) ?? existing;
        }
    }
    const { data, error } = await db
        .from("wa_conversations")
        .upsert(
            {
                channel, chat_id: chatId,
                ...(isGroup ? { is_group: true } : {}),
                ...(knownPhone ? { phone: knownPhone } : {}),
                ...(realName(who.name) ? { name: realName(who.name) } : {}),
                ...(realName(who.pushName) ? { push_name: realName(who.pushName) } : {}),
                ...(realName(who.customName) ? { custom_name: realName(who.customName) } : {}),
            },
            { onConflict: "channel,chat_id", ignoreDuplicates: false },
        )
        .select(CONV_COLS)
        .single();
    if (error) {
        log.error(`[Inbox] ensureConversation ${channel}/${chatId}: ${error.message}`);
        return null;
    }
    // a person (not a group) joins the "General" audience the first time we see them
    if (!isGroup && knownPhone) addChatToGeneral(knownPhone, realName(who.customName) || realName(who.name) || realName(who.pushName));
    return data as ConversationRow;
};

/**
 * Stores a message. Duplicates by WhatsApp message id are ignored (the web channel
 * reports our own sends twice: once from the send call, once as a message_create event).
 */
export const insertMessage = async (m: NewMessage, opts: { merge?: boolean } = {}): Promise<MessageRow | null> => {
    const conv = await ensureConversation(m.channel, m.chatId, m.chatId.endsWith("@g.us") ? {} : { pushName: m.contactName ?? null }, m.phone ?? null);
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
        ...(m.senderId ? { sender_id: m.senderId } : {}),
        ...(m.mediaName ? { media_name: m.mediaName } : {}),
        ...(m.mediaSize ? { media_size: m.mediaSize } : {}),
        ...(m.isVoice ? { is_voice: true } : {}),
        ...(m.deleted ? { deleted_at: new Date().toISOString() } : {}),
        ...(m.starred ? { starred: true } : {}),
        ...(m.quote ? { quoted_wa_id: m.quote.waId, quoted_body: m.quote.body, quoted_type: m.quote.type, quoted_from_me: m.quote.fromMe } : {}),
        created_at: new Date((m.timestamp ?? Math.floor(Date.now() / 1000)) * 1000).toISOString(),
    };
    // merge: the row may already exist from the channel's own echo (e.g. an earlier send);
    // then we only want to attach client_ref / status to it, not overwrite its created_at
    const { created_at, ...rowWithoutCreatedAt } = row;
    const { data, error } = await db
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
    const { data } = await db.from("wa_messages").select("id, status").eq("wa_message_id", waMessageId).maybeSingle();
    if (!data) return;
    if (rank[(data.status as MessageStatus) ?? "pending"] >= rank[status] && status !== "failed") return;
    const { error: e } = await db.from("wa_messages").update({ status, ...(error ? { error } : {}) }).eq("id", data.id);
    if (e) log.error(`[Inbox] updateMessageStatus ${waMessageId}: ${e.message}`);
};

export const markConversationRead = async (conversationId: string): Promise<ConversationRow | null> => {
    const { data, error } = await db
        .from("wa_conversations")
        .update({ unread_count: 0 })
        .eq("id", conversationId)
        .select(CONV_COLS)
        .maybeSingle();
    if (error) log.error(`[Inbox] markConversationRead ${conversationId}: ${error.message}`);
    return (data as ConversationRow | null) ?? null;
};

export const getConversation = async (id: string): Promise<ConversationRow | null> => {
    const { data } = await db.from("wa_conversations").select(CONV_COLS).eq("id", id).maybeSingle();
    return (data as ConversationRow | null) ?? null;
};

/** Newest incoming message id of a conversation, for "mark as read" on the channel. */
export const lastIncomingMessageId = async (conversationId: string): Promise<string | null> => {
    const { data } = await db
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
export type ConversationPatch = Partial<Pick<ConversationRow,
    "custom_name" | "name" | "push_name" | "blocked" | "status" | "unread_count" | "about" | "about_set_at" | "is_business" | "business_profile" | "pinned" | "archived" | "muted_until"
    | "is_group" | "participants_count" | "group_description" | "is_self" | "favorite" | "labels">>;

export const patchConversation = async (id: string, patch: ConversationPatch): Promise<ConversationRow | null> => {
    const { data, error } = await db.from("wa_conversations").update(patch).eq("id", id).select(CONV_COLS).maybeSingle();
    if (error) log.error(`[Inbox] patchConversation ${id}: ${error.message}`);
    return (data as ConversationRow | null) ?? null;
};



/** Attach a downloaded file to a stored message (by its WhatsApp id). */
export const setMessageMedia = async (waMessageId: string, mediaUrl: string, mediaMime: string | null, kind: MessageType, extra: { name?: string | null; size?: number | null } = {}): Promise<void> => {
    const { error } = await db.from("wa_messages").update({ media_url: mediaUrl, media_mime: mediaMime, media_name: extra.name ?? null, media_size: extra.size ?? null }).eq("wa_message_id", waMessageId);
    if (error) log.error(`[Inbox] setMessageMedia ${waMessageId}: ${error.message}`);
    // A business message with a picture under its text was stored as text: now that the file is here, show it as one
    await db.from("wa_messages").update({ type: kind }).eq("wa_message_id", waMessageId).in("type", ["text", "other"]);
};


export const getMessage = async (id: string): Promise<MessageRow | null> => {
    const { data } = await db.from("wa_messages").select(MSG_COLS).eq("id", id).maybeSingle();
    return (data as MessageRow | null) ?? null;
};

export const getMessageByWaId = async (waMessageId: string): Promise<MessageRow | null> => {
    const { data } = await db.from("wa_messages").select(MSG_COLS).eq("wa_message_id", waMessageId).maybeSingle();
    return (data as MessageRow | null) ?? null;
};

/** Sets (or, with an empty emoji, removes) one person's reaction on a message. */
export const setMessageReaction = async (waMessageId: string, who: string, emoji: string): Promise<MessageRow | null> => {
    const row = await getMessageByWaId(waMessageId);
    if (!row) return null;
    const reactions = { ...(row.reactions ?? {}) };
    if (emoji) reactions[who] = emoji;
    else delete reactions[who];
    const { data, error } = await db.from("wa_messages").update({ reactions }).eq("id", row.id).select(MSG_COLS).maybeSingle();
    if (error) log.error(`[Inbox] setMessageReaction ${waMessageId}: ${error.message}`);
    return (data as MessageRow | null) ?? null;
};

/** New text of an edited message. */
export const setMessageEdited = async (waMessageId: string, body: string): Promise<MessageRow | null> => {
    const { data, error } = await db.from("wa_messages").update({ body, edited_at: new Date().toISOString() })
        .eq("wa_message_id", waMessageId).select(MSG_COLS).maybeSingle();
    if (error) log.error(`[Inbox] setMessageEdited ${waMessageId}: ${error.message}`);
    const row = (data as MessageRow | null) ?? null;
    if (row) await refreshPreview(row);
    return row;
};

/** Deleted for everyone: the words and file go, the row stays as "This message was deleted". */
export const setMessageDeleted = async (waMessageId: string): Promise<MessageRow | null> => {
    const { data, error } = await db.from("wa_messages")
        .update({ body: null, media_url: null, media_name: null, media_size: null, reactions: {}, deleted_at: new Date().toISOString() })
        .eq("wa_message_id", waMessageId).select(MSG_COLS).maybeSingle();
    if (error) log.error(`[Inbox] setMessageDeleted ${waMessageId}: ${error.message}`);
    const row = (data as MessageRow | null) ?? null;
    if (row) await refreshPreview(row);
    return row;
};

/** Deleted only here ("delete for me"). */
export const removeMessage = async (id: string): Promise<void> => {
    const { error } = await db.from("wa_messages").delete().eq("id", id);
    if (error) log.error(`[Inbox] removeMessage ${id}: ${error.message}`);
};

/** When the edited or deleted message is the chat's latest, the chat list preview follows it. */
const refreshPreview = async (row: MessageRow) => {
    const text = row.deleted_at ? "This message was deleted" : row.body;
    if (!text) return;
    await db.from("wa_conversations").update({ last_message_text: text })
        .eq("id", row.conversation_id).eq("last_message_at", row.created_at);
};

/** Profile photo of a chat; `source` is WhatsApp's file path, used to spot a new photo. */
export const setConversationAvatar = async (id: string, patch: { avatar_url?: string | null; avatar_source?: string | null }): Promise<void> => {
    const { error } = await db.from("wa_conversations").update({ ...patch, avatar_checked_at: new Date().toISOString() }).eq("id", id);
    if (error) log.error(`[Inbox] setConversationAvatar ${id}: ${error.message}`);
};

/** Chats whose photo was checked longest ago (never-checked first). */
export const conversationsDueForAvatar = async (olderThan: Date, limit: number): Promise<ConversationRow[]> => {
    const { data } = await db.from("wa_conversations").select(CONV_COLS)
        .or(`avatar_checked_at.is.null,avatar_checked_at.lt.${olderThan.toISOString()}`)
        .order("avatar_checked_at", { ascending: true, nullsFirst: true })
        .limit(limit);
    return (data as ConversationRow[] | null) ?? [];
};

export const setMessageStarred = async (id: string, starred: boolean): Promise<MessageRow | null> => {
    const { data, error } = await db.from("wa_messages").update({ starred }).eq("id", id).select(MSG_COLS).maybeSingle();
    if (error) log.error(`[Inbox] setMessageStarred ${id}: ${error.message}`);
    return (data as MessageRow | null) ?? null;
};

/** Empties a chat here (Clear chat); the conversation stays. */
export const clearConversationMessages = async (conversationId: string): Promise<void> => {
    const { error } = await db.from("wa_messages").delete().eq("conversation_id", conversationId);
    if (error) log.error(`[Inbox] clearConversationMessages ${conversationId}: ${error.message}`);
    await db.from("wa_conversations").update({ last_message_text: null, unread_count: 0 }).eq("id", conversationId);
};

/** Removes a chat and its messages here (Delete chat). */
export const deleteConversation = async (conversationId: string): Promise<void> => {
    const { error } = await db.from("wa_conversations").delete().eq("id", conversationId);
    if (error) log.error(`[Inbox] deleteConversation ${conversationId}: ${error.message}`);
};

export const conversationByChatId = async (chatId: string): Promise<ConversationRow | null> => {
    const { data } = await db.from("wa_conversations").select(CONV_COLS).eq("chat_id", chatId).maybeSingle();
    return (data as ConversationRow | null) ?? null;
};

// Older versions saved the base64 thumbnail WhatsApp puts in the body of an uncaptioned photo
// as the message text, so chat previews showed "/9j/4AAQ...". Clear those once on start.
const THUMB_PREFIXES = ["/9j/", "iVBOR", "UklGR"];
export async function clearThumbnailBodies(): Promise<number> {
    let cleared = 0;
    for (const prefix of THUMB_PREFIXES) {
        const { data: rows } = await db.from("wa_messages").select("id, body").neq("type", "text").like("body", `${prefix}%`);
        const ids = ((rows ?? []) as { id: string; body: string | null }[]).filter((r) => r.body && looksLikeBase64(r.body)).map((r) => r.id);
        if (ids.length) {
            await db.from("wa_messages").update({ body: null }).in("id", ids);
            cleared += ids.length;
        }
        const { data: convs } = await db.from("wa_conversations").select("id, last_message_text").like("last_message_text", `${prefix}%`);
        const convIds = ((convs ?? []) as { id: string; last_message_text: string | null }[])
            .filter((c) => c.last_message_text && looksLikeBase64(c.last_message_text)).map((c) => c.id);
        if (convIds.length) await db.from("wa_conversations").update({ last_message_text: "📷 Photo" }).in("id", convIds);
    }
    if (cleared) log.info(`Inbox: removed image data from ${cleared} message preview(s)`);
    return cleared;
}
