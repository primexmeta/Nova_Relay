import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";
import { authenticateJWT, getIsClientReady, getWhatsAppClient, log } from "../../config";
import { channelUnavailableMessage, loadMetaConfig, senderForChannel } from "../../channels";
import { markRead as metaMarkRead, mediaKindOfMime } from "../../channels/meta/api";
import { ensureConversation, getConversation, insertMessage, lastIncomingMessageId, markConversationRead, patchConversation, uploadMedia } from "../../inbox";
import type { MessageType } from "../../inbox";

// Worker side of the inbox (all under /v1/inbox). The dashboard reads wa_conversations /
// wa_messages straight from Supabase; only things that touch a WhatsApp channel land here.

const router = Router();

const fail = (res: Response, error: unknown, status = 500) => {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[Inbox] ${message}`);
    res.status(status).json({ error: message });
};

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/**
 * POST /inbox/send  Body: { conversation_id, text, client_ref? }
 * Sends on the conversation's channel and stores the message with the caller's client_ref,
 * so the optimistic bubble in the dashboard can be matched to the stored row.
 */
router.post("/send", authenticateJWT, async (req: Request, res: Response) => {
    const { conversation_id, text, client_ref } = req.body ?? {};
    if (typeof conversation_id !== "string" || typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "conversation_id and text are required" });
        return;
    }
    const conv = await getConversation(conversation_id);
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    if (conv.blocked) {
        res.status(409).json({ error: "This contact is blocked. Unblock to send." });
        return;
    }
    const sender = await senderForChannel(conv.channel);
    if (!sender) {
        res.status(503).json({ error: channelUnavailableMessage(conv.channel) });
        return;
    }
    const body = text.trim().slice(0, 4096);
    try {
        const sent = await sender.sendText(conv.chat_id, body);
        const row = await insertMessage(
            { channel: conv.channel, chatId: conv.chat_id, direction: "out", body, status: "sent", waMessageId: sent.id ?? null, clientRef: str(client_ref) ?? null },
            { merge: true }
        );
        res.json({ message: row, wa_message_id: sent.id ?? null });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await insertMessage({ channel: conv.channel, chatId: conv.chat_id, direction: "out", body, status: "failed", clientRef: str(client_ref) ?? null });
        fail(res, message, 502);
    }
});

// Meta's per-type limits (the web channel is more lenient; using the stricter set keeps one rule).
const LIMITS: Record<string, number> = { image: 5 * 1024 * 1024, sticker: 500 * 1024, video: 16 * 1024 * 1024, audio: 16 * 1024 * 1024, document: 100 * 1024 * 1024 };
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

/**
 * POST /inbox/media  multipart: file, conversation_id, caption?, client_ref?
 * Attachment from the dashboard composer. The file goes to Storage (so the inbox can show
 * it) and to the channel: Meta = upload → send by media id; web = sent as MessageMedia.
 */
router.post("/media", authenticateJWT, upload.single("file"), async (req: Request, res: Response) => {
    const file = (req as Request & { file?: Express.Multer.File }).file;
    const conversationId = str(req.body?.conversation_id);
    const caption = (str(req.body?.caption) ?? "").trim().slice(0, 1024);
    const clientRef = str(req.body?.client_ref) ?? null;
    if (!file || !conversationId) {
        res.status(400).json({ error: "file and conversation_id are required" });
        return;
    }
    const mime = file.mimetype || "application/octet-stream";
    const kind = mediaKindOfMime(mime);
    if (file.size > (LIMITS[kind] ?? LIMITS.document!)) {
        res.status(413).json({ error: `${kind} files can be at most ${Math.round((LIMITS[kind] ?? 0) / 1024 / 1024) || 0.5} MB on WhatsApp` });
        return;
    }
    const conv = await getConversation(conversationId);
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    if (conv.blocked) {
        res.status(409).json({ error: "This contact is blocked. Unblock to send." });
        return;
    }
    const sender = await senderForChannel(conv.channel);
    if (!sender) {
        res.status(503).json({ error: channelUnavailableMessage(conv.channel) });
        return;
    }
    const type: MessageType = kind === "sticker" ? "sticker" : kind;
    const bytes = new Uint8Array(file.buffer);
    const mediaUrl = await uploadMedia(bytes, mime, `${conv.chat_id.split("@")[0]}-${Date.now()}`, file.originalname);
    try {
        const sent = await sender.sendMediaBytes(conv.chat_id, { bytes, mime, filename: file.originalname || `file.${mime.split("/")[1] ?? "bin"}` }, caption || undefined);
        const row = await insertMessage(
            { channel: conv.channel, chatId: conv.chat_id, direction: "out", type, body: caption || null, mediaUrl, mediaMime: mime, status: "sent", waMessageId: sent.id ?? null, clientRef },
            { merge: true }
        );
        res.json({ message: row, wa_message_id: sent.id ?? null });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await insertMessage({ channel: conv.channel, chatId: conv.chat_id, direction: "out", type, body: caption || null, mediaUrl, mediaMime: mime, status: "failed", clientRef });
        fail(res, message, 502);
    }
});

/**
 * POST /inbox/block  Body: { conversation_id, blocked }
 * Blocks / unblocks the contact on the channel (Meta block_users / WhatsApp Web contact block)
 * and mirrors the flag on the conversation.
 */
router.post("/block", authenticateJWT, async (req: Request, res: Response) => {
    const id = str(req.body?.conversation_id);
    const blocked = req.body?.blocked;
    if (!id || typeof blocked !== "boolean") {
        res.status(400).json({ error: "conversation_id and blocked (boolean) are required" });
        return;
    }
    const conv = await getConversation(id);
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    const sender = await senderForChannel(conv.channel);
    if (!sender) {
        res.status(503).json({ error: channelUnavailableMessage(conv.channel) });
        return;
    }
    try {
        await sender.setBlocked(conv.chat_id, blocked);
        res.json({ conversation: await patchConversation(id, { blocked }) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/update  Body: { conversation_id, name?, status? } — rename / close / reopen (no channel call). */
router.post("/update", authenticateJWT, async (req: Request, res: Response) => {
    const id = str(req.body?.conversation_id);
    if (!id) {
        res.status(400).json({ error: "conversation_id is required" });
        return;
    }
    const patch: { name?: string | null; status?: "open" | "closed" } = {};
    if ("name" in (req.body ?? {})) patch.name = str(req.body.name)?.trim().slice(0, 120) || null;
    if (req.body?.status === "open" || req.body?.status === "closed") patch.status = req.body.status;
    if (!Object.keys(patch).length) {
        res.status(400).json({ error: "Nothing to update" });
        return;
    }
    const conv = await patchConversation(id, patch);
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    res.json({ conversation: conv });
});

/**
 * POST /inbox/start  Body: { channel, phone }
 * Opens (or finds) a conversation with a number so the dashboard can write first.
 */
router.post("/start", authenticateJWT, async (req: Request, res: Response) => {
    const { channel, phone, name } = req.body ?? {};
    const digits = String(phone ?? "").replace(/\D/g, "");
    if ((channel !== "web" && channel !== "meta") || digits.length < 8) {
        res.status(400).json({ error: "channel (web | meta) and a valid phone are required" });
        return;
    }
    const conv = await ensureConversation(channel, `${digits}@c.us`, typeof name === "string" && name.trim() ? name.trim() : null);
    if (!conv) {
        fail(res, "Could not create the conversation");
        return;
    }
    res.json({ conversation: conv });
});

/**
 * POST /inbox/read  Body: { conversation_id }
 * Clears the unread counter and tells the channel the chat was seen (blue ticks for the customer).
 */
router.post("/read", authenticateJWT, async (req: Request, res: Response) => {
    const id = req.body?.conversation_id;
    if (typeof id !== "string") {
        res.status(400).json({ error: "conversation_id is required" });
        return;
    }
    const conv = await markConversationRead(id);
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    try {
        if (conv.channel === "web") {
            const client = getIsClientReady() ? getWhatsAppClient() : null;
            if (client) await client.sendSeen(conv.chat_id).catch(() => {});
        } else {
            const last = await lastIncomingMessageId(id);
            if (last) await metaMarkRead(await loadMetaConfig(), last);
        }
    } catch (e) {
        log.error(`[Inbox] seen ${id}: ${e instanceof Error ? e.message : e}`);
    }
    res.json({ conversation: conv });
});

/**
 * POST /inbox/sync  (WhatsApp Web only)
 * Seeds conversations from the phone's existing private chats (name + last message),
 * so the inbox isn't empty on first open. Messages themselves arrive as they happen.
 */
router.post("/sync", authenticateJWT, async (_req: Request, res: Response) => {
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!client) {
        res.status(503).json({ error: "WhatsApp is not connected" });
        return;
    }
    try {
        const chats = await client.getChats();
        let synced = 0;
        for (const chat of chats.filter((c) => !c.isGroup && c.id._serialized.endsWith("@c.us")).slice(0, 300)) {
            const conv = await ensureConversation("web", chat.id._serialized, chat.name || null);
            if (!conv) continue;
            synced++;
            const last = chat.lastMessage;
            if (last && (last.body || last.hasMedia)) {
                await insertMessage({
                    channel: "web", chatId: chat.id._serialized, direction: last.fromMe ? "out" : "in",
                    type: last.type === "chat" ? "text" : "other", body: last.body || null,
                    status: last.fromMe ? "sent" : "received", waMessageId: last.id._serialized, timestamp: last.timestamp,
                });
            }
        }
        res.json({ synced });
    } catch (error) {
        fail(res, error);
    }
});

export default router;
