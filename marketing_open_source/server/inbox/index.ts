// Inbox hooks. Called from the WhatsApp Web event handlers; each turns a WhatsApp
// event into wa_messages / wa_conversations rows.

import type { Message, MessageMedia } from "whatsapp-web.js";
import { log } from "../config";
import { isGroupChat } from "../channels/types";
import { uploadBase64 } from "./media";
import { insertMessage, updateMessageStatus, type MessageType } from "./store";

export * from "./store";
export * from "./media";

// ─── WhatsApp Web ────────────────────────────────────────────────────────────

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
        default: return "other";
    }
};

const webName = (msg: Message) => ((msg as unknown as { _data?: { notifyName?: string } })._data?.notifyName) || null;

/**
 * A DM on the QR-linked number, incoming or our own (message / message_create events).
 * `downloaded` is the media the caller already fetched (incoming only); own messages
 * with media are fetched here.
 */
export const recordWebMessage = async (msg: Message, downloaded?: MessageMedia | null): Promise<void> => {
    const chatId = msg.fromMe ? msg.to : msg.from;
    if (!chatId || isGroupChat(chatId) || chatId.endsWith("@broadcast")) return;
    const type = webTypeOf(String(msg.type));
    let mediaUrl: string | null = null;
    let mediaMime: string | null = null;
    try {
        const media = downloaded ?? (msg.hasMedia && type !== "other" ? await msg.downloadMedia().catch(() => null) : null);
        if (media?.data) {
            mediaMime = media.mimetype;
            mediaUrl = await uploadBase64(media.data, media.mimetype, msg.id._serialized, media.filename);
        }
    } catch (e) {
        log.error(`[Inbox] web media ${msg.id._serialized}: ${e instanceof Error ? e.message : e}`);
    }
    await insertMessage({
        channel: "web",
        chatId,
        direction: msg.fromMe ? "out" : "in",
        type,
        body: msg.body || null,
        mediaUrl,
        mediaMime,
        status: msg.fromMe ? "sent" : "received",
        waMessageId: msg.id._serialized,
        senderName: msg.fromMe ? null : webName(msg),
        contactName: msg.fromMe ? null : webName(msg),
        timestamp: msg.timestamp,
    });
};

/** message_ack → delivery status on our own messages. */
export const recordWebAck = (waMessageId: string, status: "sent" | "delivered" | "read" | "failed") =>
    updateMessageStatus(waMessageId, status);
