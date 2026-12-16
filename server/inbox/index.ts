// Inbox hooks. Called from the WhatsApp Web event handlers; each turns a WhatsApp
// event into wa_messages / wa_conversations rows.

import type { Message, MessageMedia } from "whatsapp-web.js";
import { getIsClientReady, getWhatsAppClient, log } from "../config";
import { isGroupChat } from "../channels/types";
import { messageText } from "../../lib/inbox/message-text";
import { groupSenderName } from "./contacts";
import { mediaKindOfMime, uploadBase64 } from "./media";
import { insertMessage, setMessageMedia, updateMessageStatus, type MessageType, type Quote } from "./store";

export * from "./store";
export * from "./media";
export * from "./contacts";
export * from "./voice";

// ─── WhatsApp Web ────────────────────────────────────────────────────────────

/**
 * WhatsApp's own notices, not something a person sent: "messages are end-to-end encrypted", "security code changed",
 * group events, protocol frames, messages still decrypting. They carry no text or media and never go in the inbox.
 */
const SYSTEM_TYPES = new Set([
    "notification_template", "e2e_notification", "notification", "protocol", "gp2", "ciphertext",
    "broadcast_notification", "debug", "unknown", "pinned_message", "keep_in_chat",
]);

export const isSystemMessage = (type: string | undefined | null): boolean => !type || SYSTEM_TYPES.has(String(type));

/** What to show for message kinds that have no body of their own. */
const PLACEHOLDER: Record<string, string> = {
    revoked: "This message was deleted",
    call_log: "Voice or video call",
    vcard: "Contact card",
    multi_vcard: "Contact cards",
    poll_creation: "Poll",
};

/** whatsapp-web.js message types → inbox types */
export const webTypeOf = (type: string): MessageType => {
    switch (type) {
        case "chat": return "text";
        case "image": return "image";
        case "video": return "video";
        case "audio": case "ptt": return "audio";
        case "document": return "document";
        case "sticker": return "sticker";
        case "location": return "location";
        case "revoked": case "call_log": case "vcard": case "multi_vcard": case "poll_creation": return "text";
        default: return "other";
    }
};

/** WhatsApp can hang for minutes on media it no longer has; give up after 25 seconds. */
const DOWNLOAD_TIMEOUT_MS = 25_000;
export const downloadWithTimeout = (msg: Message): Promise<MessageMedia | null> =>
    Promise.race([
        msg.downloadMedia().catch(() => null),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), DOWNLOAD_TIMEOUT_MS)),
    ]).then((m) => m ?? null);

/** Size in bytes of a base64 payload. */
const sizeOfBase64 = (data: string) => Math.floor((data.length * 3) / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);

/** What a reply quotes, read from the message WhatsApp already has locally. */
export const quoteOf = async (msg: Message): Promise<Quote | null> => {
    if (!msg.hasQuotedMsg) return null;
    try {
        const q = await Promise.race([msg.getQuotedMessage(), new Promise<null>((r) => setTimeout(() => r(null), 5_000))]);
        if (!q) return null;
        return { waId: q.id?._serialized ?? null, body: messageText(q) || PLACEHOLDER[String(q.type)] || null, type: webTypeOf(String(q.type)), fromMe: !!q.fromMe };
    } catch {
        return null;
    }
};

const webName = (msg: Message) => ((msg as unknown as { _data?: { notifyName?: string } })._data?.notifyName) || null;

/**
 * A DM on the QR-linked number, incoming or our own (message / message_create events).
 * `downloaded` is the media the caller already fetched (incoming only); own messages
 * with media are fetched here.
 */
export const recordWebMessage = async (
    msg: Message,
    downloaded?: MessageMedia | null,
    phone?: string | null,
    opts: { skipDownload?: boolean } = {},
): Promise<void> => {
    if (isSystemMessage(String(msg.type))) return;
    const chatId = msg.fromMe ? msg.to : msg.from;
    // one-to-one chats and groups; not status updates, broadcast lists or channels
    if (!chatId || chatId.endsWith("@broadcast") || chatId.endsWith("@newsletter")) return;
    const group = isGroupChat(chatId);
    const body = messageText(msg) || PLACEHOLDER[String(msg.type)] || null;
    // Business messages (interactive, template, list, button replies...) carry ordinary text: show them as text.
    const mapped = webTypeOf(String(msg.type));
    const type = mapped === "other" && body ? "text" : mapped;
    // nothing to show: no words and no file (a broken or unsupported message)
    if (!body && !msg.hasMedia && !downloaded) return;
    let mediaUrl: string | null = null;
    let mediaMime: string | null = null;
    let mediaName: string | null = null;
    let mediaSize: number | null = null;
    try {
        const media = downloaded ?? (msg.hasMedia && type !== "other" && !opts.skipDownload ? await downloadWithTimeout(msg) : null);
        if (media?.data) {
            mediaMime = media.mimetype;
            mediaName = media.filename ?? null;
            mediaSize = sizeOfBase64(media.data);
            mediaUrl = await uploadBase64(media.data, media.mimetype, msg.id._serialized, media.filename);
        }
    } catch (e) {
        log.error(`[Inbox] web media ${msg.id._serialized}: ${e instanceof Error ? e.message : e}`);
    }
    await insertMessage({
        channel: "web",
        chatId,
        direction: msg.fromMe ? "out" : "in",
        type: mediaUrl && mediaMime && (type === "text" || type === "other") ? mediaKindOfMime(mediaMime) : type,
        body,
        mediaUrl,
        mediaMime,
        mediaName,
        mediaSize,
        isVoice: String(msg.type) === "ptt",
        deleted: String(msg.type) === "revoked",
        starred: !!msg.isStarred,
        quote: await quoteOf(msg),
        status: msg.fromMe ? "sent" : "received",
        waMessageId: msg.id._serialized,
        senderName: msg.fromMe ? null : group && msg.author ? await groupSenderName(getIsClientReady() ? getWhatsAppClient() : null, msg.author, webName(msg)) : webName(msg),
        senderId: group && !msg.fromMe ? msg.author ?? null : null,
        contactName: msg.fromMe ? null : webName(msg),
        phone: phone ?? null,
        timestamp: msg.timestamp,
    });
};

/** message_ack → delivery status on our own messages. */
export const recordWebAck = (waMessageId: string, status: "sent" | "delivered" | "read" | "failed") =>
    updateMessageStatus(waMessageId, status);


/**
 * Fetch and attach the file of a message stored without one (the inbox sync stores rows first so it answers quickly,
 * then fills in photos, videos and voice notes here). Returns true when a file was saved.
 */
export const attachWebMedia = async (msg: Message): Promise<boolean> => {
    if (!msg.hasMedia) return false;
    const media = await downloadWithTimeout(msg);
    if (!media?.data) return false;
    const url = await uploadBase64(media.data, media.mimetype, msg.id._serialized, media.filename);
    if (!url) return false;
    await setMessageMedia(msg.id._serialized, url, media.mimetype, mediaKindOfMime(media.mimetype), { name: media.filename ?? null, size: sizeOfBase64(media.data) });
    return true;
};
