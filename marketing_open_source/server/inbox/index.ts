// Inbox hooks for both channels. Called from the WhatsApp Web event handlers and the
// Meta webhook; each turns a channel event into wa_messages / wa_conversations rows.

import type { Message, MessageMedia } from "whatsapp-web.js";
import { log } from "../config";
import { isGroupChat } from "../channels/types";
import { fetchMedia } from "../channels/meta/api";
import type { MetaApiConfig } from "../channels/meta/config";
import type { MetaIncoming, MetaStatus } from "../channels/meta/webhook";
import { uploadBase64, uploadMedia } from "./media";
import { insertMessage, updateMessageStatus, type MessageStatus, type MessageType } from "./store";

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

// ─── Meta Cloud API ──────────────────────────────────────────────────────────

export const metaTypeOf = (ev: MetaIncoming): MessageType => {
    if (ev.kind === "text" || ev.kind === "menu_reply") return "text";
    if (ev.kind === "media") return (["image", "video", "audio", "document", "sticker"] as const).includes(ev.mediaType as "image") ? (ev.mediaType as MessageType) : "other";
    return ev.type === "location" ? "location" : "other";
};

/** An incoming Meta message; media is pulled from the Graph API into Storage. */
export const recordMetaIncoming = async (ev: MetaIncoming, cfg: MetaApiConfig): Promise<void> => {
    let mediaUrl: string | null = null;
    let mediaMime: string | null = null;
    if (ev.kind === "media" && ev.mediaId) {
        try {
            const media = await fetchMedia(cfg, ev.mediaId);
            if (media) {
                mediaMime = media.mime;
                mediaUrl = await uploadMedia(media.bytes, media.mime, ev.id, ev.filename);
            }
        } catch (e) {
            log.error(`[Inbox] meta media ${ev.id}: ${e instanceof Error ? e.message : e}`);
        }
    }
    await insertMessage({
        channel: "meta",
        chatId: ev.chatId,
        direction: "in",
        type: metaTypeOf(ev),
        body: ev.kind === "text" ? ev.text : ev.kind === "media" ? ev.caption || null : ev.kind === "menu_reply" ? ev.title : null,
        mediaUrl,
        mediaMime,
        status: "received",
        waMessageId: ev.id,
        senderName: ev.name ?? null,
        contactName: ev.name ?? null,
        timestamp: ev.timestamp,
    });
};

/** Our own Meta send (called by the Meta sender for every message it sends). */
export const recordMetaOutgoing = (chatId: string, body: string | null, waMessageId: string | undefined, type: MessageType = "text", mediaUrl?: string | null) =>
    insertMessage({ channel: "meta", chatId, direction: "out", type, body, mediaUrl: mediaUrl ?? null, status: waMessageId ? "sent" : "failed", waMessageId: waMessageId ?? null });

const META_STATUS: Record<string, MessageStatus | undefined> = { sent: "sent", delivered: "delivered", read: "read", failed: "failed" };

export const recordMetaStatuses = async (statuses: MetaStatus[]): Promise<void> => {
    for (const s of statuses) {
        const status = META_STATUS[s.status];
        if (status) await updateMessageStatus(s.id, status);
    }
};
