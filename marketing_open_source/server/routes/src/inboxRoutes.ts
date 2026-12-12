import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";
import type { Message } from "whatsapp-web.js";
import { authenticateJWT, getIsClientReady, getWhatsAppClient, log } from "../../config";
import { channelUnavailableMessage, senderForChannel } from "../../channels";
import { attachWebMedia, ensureConversation, getConversation, insertMessage, isSystemMessage, markConversationRead, mediaKindOfMime, patchConversation, recordWebMessage, uploadMedia } from "../../inbox";
import type { MessageType } from "../../inbox";

// Worker side of the inbox (all under /v1/inbox). The dashboard reads wa_conversations /
// wa_messages straight from Supabase; only things that touch WhatsApp land here.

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

// Per-type size limits for WhatsApp attachments.
const LIMITS: Record<string, number> = { image: 5 * 1024 * 1024, sticker: 500 * 1024, video: 16 * 1024 * 1024, audio: 16 * 1024 * 1024, document: 100 * 1024 * 1024 };
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

/**
 * POST /inbox/media  multipart: file, conversation_id, caption?, client_ref?
 * Attachment from the dashboard composer. The file goes to Storage (so the inbox can show
 * it) and to WhatsApp as MessageMedia.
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
 * Blocks / unblocks the contact on WhatsApp (contact block)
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
 * POST /inbox/start  Body: { phone, name? }
 * Opens (or finds) a conversation with a number so the dashboard can write first.
 */
router.post("/start", authenticateJWT, async (req: Request, res: Response) => {
    const { phone, name } = req.body ?? {};
    const digits = String(phone ?? "").replace(/\D/g, "");
    if (digits.length < 8) {
        res.status(400).json({ error: "a valid phone is required" });
        return;
    }
    const conv = await ensureConversation("web", `${digits}@c.us`, typeof name === "string" && name.trim() ? name.trim() : null);
    if (!conv) {
        fail(res, "Could not create the conversation");
        return;
    }
    res.json({ conversation: conv });
});

/**
 * POST /inbox/read  Body: { conversation_id }
 * Clears the unread counter and tells WhatsApp the chat was seen (blue ticks for the customer).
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
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        if (client) await client.sendSeen(conv.chat_id).catch(() => {});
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
        const chats = (await client.getChats())
            .filter((c) => !c.isGroup && (c.id._serialized.endsWith("@c.us") || c.id._serialized.endsWith("@lid")))
            .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0)); // newest first
        // Real phone numbers for chats WhatsApp identifies by a private @lid id, looked up in one call.
        const phoneOf = new Map<string, string>();
        const lidIds = chats.map((c) => c.id._serialized).filter((id) => id.endsWith("@lid"));
        if (lidIds.length) {
            try {
                const pairs = await client.getContactLidAndPhone(lidIds);
                for (const p of pairs) if (p?.lid && p?.pn) phoneOf.set(p.lid, p.pn);
            } catch (e) {
                log.warning(`[Inbox] could not look up phone numbers for @lid chats: ${e instanceof Error ? e.message : e}`);
            }
        }

        let synced = 0;
        const needMedia: Message[] = [];
        // every one-to-one chat, ten at a time: quick, without opening hundreds of database requests at once
        const BATCH = 10;
        for (let i = 0; i < chats.length; i += BATCH) {
            const results = await Promise.all(chats.slice(i, i + BATCH).map(async (chat) => {
                const chatId = chat.id._serialized;
                const phone = phoneOf.get(chatId) ?? null;
                const conv = await ensureConversation("web", chatId, chat.name || null, phone);
                if (!conv) return false;
                // the latest message a person actually sent (WhatsApp's own notices are skipped); media is downloaded
                let last = chat.lastMessage && !isSystemMessage(String(chat.lastMessage.type)) ? chat.lastMessage : null;
                if (!last) {
                    const recent = await chat.fetchMessages({ limit: 15 }).catch(() => []);
                    last = [...recent].reverse().find((m) => !isSystemMessage(String(m.type))) ?? null;
                }
                if (last) {
                    // store the row now; the file (photo, video, voice note) is fetched after we answer
                    await recordWebMessage(last, null, phone, { skipDownload: true }).catch(() => undefined);
                    if (last.hasMedia) needMedia.push(last);
                }
                // unread as WhatsApp counts it, not "one new message" for every chat we just copied in
                await patchConversation(conv.id, { unread_count: chat.unreadCount ?? 0 }).catch(() => undefined);
                return true;
            }));
            synced += results.filter(Boolean).length;
        }
        res.json({ synced, total: chats.length, media_pending: needMedia.length });

        // Files in the background, three at a time; each one appears in the inbox as it lands.
        void (async () => {
            let saved = 0;
            for (let i = 0; i < needMedia.length; i += 3) {
                const done = await Promise.all(needMedia.slice(i, i + 3).map((m) => attachWebMedia(m).catch(() => false)));
                saved += done.filter(Boolean).length;
            }
            log.info(`[Inbox] sync media: ${saved} of ${needMedia.length} files saved (the rest are no longer on the phone)`);
        })();
    } catch (error) {
        fail(res, error);
    }
});

export default router;
