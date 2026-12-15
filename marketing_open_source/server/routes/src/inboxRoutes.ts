import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";
import { Poll, ScheduledEvent, type Message } from "whatsapp-web.js";
import { authenticateJWT, getIsClientReady, getWhatsAppClient, isBrokenPageError, log, recoverWhatsAppSession } from "../../config";
import { channelUnavailableMessage, senderForChannel } from "../../channels";
import { attachWebMedia, ensureConversation, getConversation, getMessage, insertMessage, isSystemMessage, markConversationRead, mediaKindOfMime, patchConversation, prepareVoiceNote, recordWebMessage, refreshContact, refreshDueContacts, backfillGroupSenders, lookupSenders, lookupPerson, removeMessage, setMessageDeleted, setMessageStarred, clearConversationMessages, deleteConversation, setMessageEdited, setMessageReaction, uploadMedia } from "../../inbox";
import type { ConversationPatch, Quote } from "../../inbox";
import type { MessageType } from "../../inbox";

// Worker side of the inbox (all under /v1/inbox). The dashboard reads wa_conversations /
// wa_messages straight from the database; only things that touch WhatsApp land here.

const router = Router();

const RECONNECTING = "WhatsApp is reconnecting. Try again in a few seconds.";

const fail = (res: Response, error: unknown, status = 500) => {
    if (isBrokenPageError(error)) {
        // The WhatsApp page under the client broke; restart it with the saved login instead of showing a browser error.
        log.warning(`[Inbox] ${error instanceof Error ? error.message : error}`);
        void recoverWhatsAppSession("inbox request failed");
        res.status(503).json({ error: RECONNECTING });
        return;
    }
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[Inbox] ${message}`);
    res.status(status).json({ error: message });
};

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/** The message a dashboard reply quotes (by our row id), as the WhatsApp id to send with and the copy to store. */
const replyTarget = async (replyTo: unknown, conversationId: string): Promise<{ quotedMessageId?: string; quote: Quote | null }> => {
    const id = str(replyTo);
    if (!id) return { quote: null };
    const m = await getMessage(id);
    if (!m || m.conversation_id !== conversationId || !m.wa_message_id) return { quote: null };
    return {
        quotedMessageId: m.wa_message_id,
        quote: { waId: m.wa_message_id, body: m.deleted_at ? null : m.body, type: m.type, fromMe: m.direction === "out" },
    };
};

/** The live WhatsApp message behind one of our rows, or an error to send back. */
const liveMessage = async (res: Response, messageId: unknown) => {
    const id = str(messageId);
    const row = id ? await getMessage(id) : null;
    if (!row || !row.wa_message_id) {
        res.status(404).json({ error: "Message not found" });
        return null;
    }
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!client) {
        res.status(503).json({ error: "WhatsApp is not connected" });
        return null;
    }
    const msg = await client.getMessageById(row.wa_message_id).catch(() => null);
    if (!msg) {
        res.status(410).json({ error: "WhatsApp no longer has this message" });
        return null;
    }
    return { row, msg, client };
};

/**
 * POST /inbox/send  Body: { conversation_id, text, client_ref? }
 * Sends on the conversation's channel and stores the message with the caller's client_ref,
 * so the optimistic bubble in the dashboard can be matched to the stored row.
 */
router.post("/send", authenticateJWT, async (req: Request, res: Response) => {
    const { conversation_id, text, client_ref, reply_to } = req.body ?? {};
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
    const { quotedMessageId, quote } = await replyTarget(reply_to, conv.id);
    try {
        const sent = await sender.sendText(conv.chat_id, body, quotedMessageId ? { quotedMessageId } : undefined);
        const row = await insertMessage(
            { channel: conv.channel, chatId: conv.chat_id, direction: "out", body, status: "sent", waMessageId: sent.id ?? null, clientRef: str(client_ref) ?? null, quote },
            { merge: true }
        );
        res.json({ message: row, wa_message_id: sent.id ?? null });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await insertMessage({ channel: conv.channel, chatId: conv.chat_id, direction: "out", body, status: "failed", clientRef: str(client_ref) ?? null, quote });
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
    const wantsVoice = req.body?.voice === "1";
    const wantsSticker = req.body?.sticker === "1";
    if (!file || !conversationId) {
        res.status(400).json({ error: "file and conversation_id are required" });
        return;
    }
    let mime = file.mimetype || "application/octet-stream";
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
    if (wantsSticker && kind !== "image") {
        res.status(400).json({ error: "A sticker is made from a picture" });
        return;
    }
    const type: MessageType = wantsSticker || kind === "sticker" ? "sticker" : kind;
    let bytes: Uint8Array = new Uint8Array(file.buffer);
    let filename = file.originalname || `file.${mime.split("/")[1] ?? "bin"}`;
    let voice = false;
    if (wantsVoice && kind === "audio") {
        const v = await prepareVoiceNote(bytes, mime);
        bytes = v.bytes; mime = v.mime; voice = v.voice;
        filename = voice ? "voice.ogg" : filename;
    }
    const { quotedMessageId, quote } = await replyTarget(req.body?.reply_to, conv.id);
    const mediaUrl = await uploadMedia(bytes, mime, `${conv.chat_id.split("@")[0]}-${Date.now()}`, filename);
    const fileInfo = { mediaName: voice ? null : filename, mediaSize: bytes.byteLength, isVoice: voice, quote };
    try {
        const sent = await sender.sendMediaBytes(conv.chat_id, { bytes, mime, filename }, voice ? undefined : caption || undefined, { voice, sticker: wantsSticker, ...(quotedMessageId ? { quotedMessageId } : {}) });
        const row = await insertMessage(
            { channel: conv.channel, chatId: conv.chat_id, direction: "out", type, body: (!voice && caption) || null, mediaUrl, mediaMime: mime, status: "sent", waMessageId: sent.id ?? null, clientRef, ...fileInfo },
            { merge: true }
        );
        res.json({ message: row, wa_message_id: sent.id ?? null });
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        await insertMessage({ channel: conv.channel, chatId: conv.chat_id, direction: "out", type, body: (!voice && caption) || null, mediaUrl, mediaMime: mime, status: "failed", clientRef, ...fileInfo });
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
    // the owner's own name for the contact; empty clears it and WhatsApp's names show again
    const patch: { custom_name?: string | null; status?: "open" | "closed"; labels?: string[] } = {};
    // the chat's lists ("Add to list"): short names, no duplicates
    if (Array.isArray(req.body?.labels)) patch.labels = [...new Set<string>(req.body.labels.map((l: unknown) => String(l ?? "").trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
    if ("name" in (req.body ?? {})) patch.custom_name = str(req.body.name)?.trim().slice(0, 120) || null;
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
    // "Message" on a group member's profile: start the chat by their WhatsApp id (a private @lid id has no number)
    const chatId = str(req.body?.chat_id);
    if (chatId) {
        if (!/^\d{5,20}@(c\.us|lid)$/.test(chatId)) {
            res.status(400).json({ error: "a valid chat_id is required" });
            return;
        }
        const conv = await ensureConversation("web", chatId, { pushName: str(req.body?.push_name) ?? null }, str(req.body?.phone_number) ?? null);
        if (!conv) {
            fail(res, "Could not create the conversation");
            return;
        }
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        if (client) await Promise.race([refreshContact(client, conv), new Promise((r) => setTimeout(r, 8000))]).catch(() => undefined);
        res.json({ conversation: (await getConversation(conv.id)) ?? conv });
        return;
    }
    const digits = String(phone ?? "").replace(/\D/g, "");
    if (digits.length < 8) {
        res.status(400).json({ error: "a valid phone is required" });
        return;
    }
    const conv = await ensureConversation("web", `${digits}@c.us`, { customName: typeof name === "string" ? name : null });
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


/** POST /inbox/react  Body: { message_id, emoji }  (empty emoji removes our reaction) */
router.post("/react", authenticateJWT, async (req: Request, res: Response) => {
    const emoji = typeof req.body?.emoji === "string" ? req.body.emoji.slice(0, 16) : null;
    if (emoji === null) {
        res.status(400).json({ error: "emoji is required" });
        return;
    }
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    try {
        await live.msg.react(emoji);
        res.json({ message: await setMessageReaction(live.row.wa_message_id!, "me", emoji) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/edit  Body: { message_id, text }  (our own text messages, within WhatsApp's 15 minutes) */
router.post("/edit", authenticateJWT, async (req: Request, res: Response) => {
    const text = str(req.body?.text)?.trim();
    if (!text) {
        res.status(400).json({ error: "text is required" });
        return;
    }
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    if (live.row.direction !== "out" || live.row.type !== "text") {
        res.status(400).json({ error: "Only your own text messages can be edited" });
        return;
    }
    if (Date.now() - new Date(live.row.created_at).getTime() > 15 * 60_000) {
        res.status(400).json({ error: "WhatsApp only allows editing for 15 minutes after sending" });
        return;
    }
    try {
        const edited = await live.msg.edit(text.slice(0, 4096));
        if (!edited) throw new Error("WhatsApp did not accept the edit");
        res.json({ message: await setMessageEdited(live.row.wa_message_id!, text.slice(0, 4096)) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/delete  Body: { message_id, everyone }  everyone: delete on WhatsApp for both sides; else only here */
router.post("/delete", authenticateJWT, async (req: Request, res: Response) => {
    const everyone = req.body?.everyone === true;
    if (!everyone) {
        const row = str(req.body?.message_id) ? await getMessage(req.body.message_id) : null;
        if (!row) {
            res.status(404).json({ error: "Message not found" });
            return;
        }
        // delete for me: hide it on the phone too when WhatsApp still has it
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        if (client && row.wa_message_id) {
            const msg = await client.getMessageById(row.wa_message_id).catch(() => null);
            await msg?.delete(false).catch(() => undefined);
        }
        await removeMessage(row.id);
        res.json({ removed: row.id });
        return;
    }
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    if (live.row.direction !== "out") {
        res.status(400).json({ error: "Only your own messages can be deleted for everyone" });
        return;
    }
    try {
        await live.msg.delete(true);
        res.json({ message: await setMessageDeleted(live.row.wa_message_id!) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/forward  Body: { message_id, conversation_id }  forwards a message to another chat */
router.post("/forward", authenticateJWT, async (req: Request, res: Response) => {
    const target = str(req.body?.conversation_id) ? await getConversation(req.body.conversation_id) : null;
    if (!target) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    if (target.blocked) {
        res.status(409).json({ error: "That contact is blocked" });
        return;
    }
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    try {
        await live.msg.forward(target.chat_id);
        res.json({ ok: true });
    } catch (error) {
        fail(res, error, 502);
    }
});

/**
 * POST /inbox/compose  Body: { conversation_id, kind: "contact" | "poll" | "event", client_ref?, ... }
 *   contact: { contact_conversation_id }      sends that person as a contact card
 *   poll:    { question, options[], multiple } a WhatsApp poll (2 to 12 options)
 *   event:   { name, start, end?, description?, location? }
 */
router.post("/compose", authenticateJWT, async (req: Request, res: Response) => {
    const conv = await getConversation(str(req.body?.conversation_id) ?? "");
    if (!conv) { res.status(404).json({ error: "Conversation not found" }); return; }
    if (conv.blocked) { res.status(409).json({ error: "This contact is blocked. Unblock to send." }); return; }
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!client) { res.status(503).json({ error: "WhatsApp is not connected" }); return; }
    const kind = str(req.body?.kind);
    let content: unknown;
    let body: string;
    try {
        if (kind === "contact") {
            const other = await getConversation(str(req.body?.contact_conversation_id) ?? "");
            if (!other || other.is_group) { res.status(400).json({ error: "Pick a contact to share" }); return; }
            content = await client.getContactById(other.chat_id);
            body = `👤 ${other.custom_name || other.name || other.push_name || (other.phone ? `+${other.phone}` : "Contact")}${other.phone ? `\n+${other.phone}` : ""}`;
        } else if (kind === "poll") {
            const question = (str(req.body?.question) ?? "").trim().slice(0, 255);
            const options = (Array.isArray(req.body?.options) ? req.body.options : []).map((o: unknown) => String(o ?? "").trim().slice(0, 100)).filter(Boolean);
            if (!question || options.length < 2 || options.length > 12 || new Set(options).size !== options.length) {
                res.status(400).json({ error: "A poll needs a question and 2 to 12 different options" }); return;
            }
            content = new Poll(question, options, { allowMultipleAnswers: !!req.body?.multiple, messageSecret: undefined });
            body = `📊 ${question}\n${options.map((o: string) => `○ ${o}`).join("\n")}`;
        } else if (kind === "event") {
            const name = (str(req.body?.name) ?? "").trim().slice(0, 255);
            const start = new Date(str(req.body?.start) ?? "");
            const end = str(req.body?.end) ? new Date(str(req.body?.end)!) : undefined;
            if (!name || Number.isNaN(start.getTime())) { res.status(400).json({ error: "An event needs a name and a start time" }); return; }
            if (end && (Number.isNaN(end.getTime()) || end <= start)) { res.status(400).json({ error: "The end must be after the start" }); return; }
            content = new ScheduledEvent(name, start, {
                description: str(req.body?.description)?.slice(0, 2048), location: str(req.body?.location)?.slice(0, 255), endTime: end,
                // WhatsApp Web no longer has the module that makes event call links, so events go without one
                callType: "none", messageSecret: undefined,
            });
            const when = start.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
            body = `📅 ${name}\n${when}${str(req.body?.location) ? `\n📍 ${str(req.body?.location)}` : ""}${str(req.body?.description) ? `\n${str(req.body?.description)}` : ""}`;
        } else {
            res.status(400).json({ error: "Unknown kind" }); return;
        }
    } catch (error) {
        fail(res, error, 502); return;
    }
    const clientRef = str(req.body?.client_ref) ?? null;
    try {
        const sent = await client.sendMessage(conv.chat_id, content as never);
        const row = await insertMessage(
            { channel: conv.channel, chatId: conv.chat_id, direction: "out", type: "text", body, status: "sent", waMessageId: sent?.id?._serialized ?? null, clientRef },
            { merge: true }
        );
        res.json({ message: row });
    } catch (error) {
        fail(res, error, 502);
    }
});

/**
 * POST /inbox/senders  Body: { ids: string[] }
 * Photo, name and number for group members (the avatar beside their messages). At most 100 ids.
 */
router.post("/senders", authenticateJWT, async (req: Request, res: Response) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String).filter((x: string) => /@(lid|c\.us)$/.test(x)).slice(0, 100);
    try {
        res.json({ senders: await lookupSenders(getIsClientReady() ? getWhatsAppClient() : null, ids) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/typing  Body: { conversation_id }  shows "typing…" to the contact for a few seconds */
/**
 * POST /inbox/person  Body: { id }  (a group member's WhatsApp id)
 * Their chat when you have one ({ conversation_id }), otherwise their profile read live from WhatsApp ({ person }).
 */
router.post("/person", authenticateJWT, async (req: Request, res: Response) => {
    const id = str(req.body?.id);
    if (!id || !/^\d{5,20}@(c\.us|lid)$/.test(id)) {
        res.status(400).json({ error: "a valid id is required" });
        return;
    }
    try {
        res.json(await lookupPerson(getIsClientReady() ? getWhatsAppClient() : null, id));
    } catch (error) {
        fail(res, error, 502);
    }
});

router.post("/typing", authenticateJWT, async (req: Request, res: Response) => {
    const conv = str(req.body?.conversation_id) ? await getConversation(req.body.conversation_id) : null;
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (conv && client) {
        const chat = await client.getChatById(conv.chat_id).catch(() => null);
        await chat?.sendStateTyping().catch(() => undefined);
    }
    res.json({ ok: true });
});

/** POST /inbox/contact  Body: { conversation_id }  re-reads the contact's names and photo (at most every 2 minutes; force: now) */
router.post("/contact", authenticateJWT, async (req: Request, res: Response) => {
    const conv = str(req.body?.conversation_id) ? await getConversation(req.body.conversation_id) : null;
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    if (client) await refreshContact(client, conv, req.body?.force === true ? 0 : 2 * 60_000);
    res.json({ conversation: await getConversation(conv.id) });
});

/**
 * POST /inbox/chat  Body: { conversation_id, action, hours? }
 * Chat options, done on WhatsApp and mirrored here:
 *   pin | unpin | archive | unarchive | mute (hours: 8, 168, or 0 for always) | unmute | mark_unread | clear | delete
 */
router.post("/chat", authenticateJWT, async (req: Request, res: Response) => {
    const action = str(req.body?.action);
    const conv = str(req.body?.conversation_id) ? await getConversation(req.body.conversation_id) : null;
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    // Favorites live in the dashboard
    if (action === "favorite" || action === "unfavorite") {
        res.json({ conversation: await patchConversation(conv.id, { favorite: action === "favorite" }) });
        return;
    }
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!client) {
        res.status(503).json({ error: "WhatsApp is not connected" });
        return;
    }
    try {
        const chat = await client.getChatById(conv.chat_id);
        // WhatsApp applies the change at once but reports the old state for a moment, so store what we just set
        let patch: ConversationPatch = {};
        switch (action) {
            case "pin": await chat.pin(); patch = { pinned: true }; break;
            case "unpin": await chat.unpin(); patch = { pinned: false }; break;
            case "archive": await chat.archive(); patch = { archived: true }; break;
            case "unarchive": await chat.unarchive(); patch = { archived: false }; break;
            case "mute": {
                const hours = Number(req.body?.hours ?? 0);
                const until = hours > 0 ? new Date(Date.now() + hours * 3600_000) : null;
                await chat.mute(until ?? undefined);
                patch = { muted_until: until ? until.toISOString() : "infinity" };
                break;
            }
            case "unmute": await chat.unmute(); patch = { muted_until: null }; break;
            case "leave": {
                if (!chat.isGroup) { res.status(400).json({ error: "Only a group can be left" }); return; }
                await (chat as unknown as { leave: () => Promise<void> }).leave();
                patch = { status: "closed" };
                break;
            }
            case "mark_unread": {
                await chat.markUnread();
                patch = { unread_count: Math.max(1, conv.unread_count) };
                break;
            }
            case "clear": {
                await chat.clearMessages();
                await clearConversationMessages(conv.id);
                res.json({ conversation: await getConversation(conv.id), cleared: true });
                return;
            }
            case "delete": {
                await chat.delete();
                await deleteConversation(conv.id);
                res.json({ deleted: conv.id });
                return;
            }
            default:
                res.status(400).json({ error: "Unknown action" });
                return;
        }
        res.json({ conversation: await patchConversation(conv.id, patch) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/star  Body: { message_id, starred } */
router.post("/star", authenticateJWT, async (req: Request, res: Response) => {
    const starred = req.body?.starred === true;
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    try {
        if (starred) await live.msg.star();
        else await live.msg.unstar();
        res.json({ message: await setMessageStarred(live.row.id, starred) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/info  Body: { message_id }  delivered / read times of one of our messages */
router.post("/info", authenticateJWT, async (req: Request, res: Response) => {
    const live = await liveMessage(res, req.body?.message_id);
    if (!live) return;
    try {
        const info = (await live.msg.getInfo()) as unknown as { delivery?: { t?: number }[]; read?: { t?: number }[]; played?: { t?: number }[] } | null;
        const first = (list?: { t?: number }[]) => (list?.[0]?.t ? new Date(list[0].t * 1000).toISOString() : null);
        res.json({ sent_at: live.row.created_at, delivered_at: first(info?.delivery), read_at: first(info?.read), played_at: first(info?.played) });
    } catch (error) {
        fail(res, error, 502);
    }
});

/** POST /inbox/profile  Body: { conversation_id }  live extras for Contact info: groups you share with them */
router.post("/profile", authenticateJWT, async (req: Request, res: Response) => {
    const conv = str(req.body?.conversation_id) ? await getConversation(req.body.conversation_id) : null;
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!conv) {
        res.status(404).json({ error: "Conversation not found" });
        return;
    }
    if (!client) {
        res.json({ common_groups: [] });
        return;
    }
    if (conv.is_group) {
        try {
            const chat = await client.getChatById(conv.chat_id);
            const parts = ((chat as unknown as { groupMetadata?: { participants?: { id: { _serialized: string; user: string }; isAdmin?: boolean; isSuperAdmin?: boolean }[]; creation?: number } }).groupMetadata?.participants ?? []);
            const contacts = new Map((await client.getContacts().catch(() => [])).map((c) => [c.id._serialized, c]));
            const me = client.info?.wid?._serialized;
            const members = parts.slice(0, 500).map((p) => {
                const c = contacts.get(p.id._serialized) as unknown as { name?: string; pushname?: string; number?: string; isMe?: boolean } | undefined;
                return {
                    id: p.id._serialized,
                    name: c?.isMe || p.id._serialized === me ? "You" : (c?.name || (c?.pushname ? `~${c.pushname}` : null) || (c?.number ? `+${c.number}` : p.id._serialized.endsWith("@c.us") ? `+${p.id.user}` : "Member")),
                    admin: !!(p.isAdmin || p.isSuperAdmin),
                };
            }).sort((a, b) => Number(b.name === "You") - Number(a.name === "You") || Number(b.admin) - Number(a.admin) || a.name.localeCompare(b.name));
            res.json({ common_groups: [], members, members_total: parts.length });
        } catch (error) {
            fail(res, error, 502);
        }
        return;
    }
    try {
        const contact = await client.getContactById(conv.chat_id);
        const ids = await Promise.race([contact.getCommonGroups(), new Promise<[]>((r) => setTimeout(() => r([]), 8000))]).catch(() => []);
        const groups = await Promise.all((ids as { _serialized: string }[]).slice(0, 30).map(async (id) => {
            const chat = await client.getChatById(id._serialized).catch(() => null);
            const participants = (chat as unknown as { participants?: unknown[] } | null)?.participants?.length ?? null;
            return { id: id._serialized, name: chat?.name ?? "Group", participants };
        }));
        res.json({ common_groups: groups });
    } catch (error) {
        fail(res, error, 502);
    }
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
            .filter((c) => c.isGroup || c.id._serialized.endsWith("@c.us") || c.id._serialized.endsWith("@lid"))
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
        // your own number ("Message yourself")
        const myDigits = client.info?.wid?.user ?? null;
        // every one-to-one chat, ten at a time: quick, without opening hundreds of database requests at once
        const BATCH = 10;
        for (let i = 0; i < chats.length; i += BATCH) {
            const results = await Promise.all(chats.slice(i, i + BATCH).map(async (chat) => {
                const chatId = chat.id._serialized;
                const phone = phoneOf.get(chatId) ?? null;
                const conv = await ensureConversation("web", chatId, {}, phone);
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
                const c = chat as unknown as { pinned?: boolean; archived?: boolean; isMuted?: boolean; muteExpiration?: number; groupMetadata?: { participants?: unknown[] } };
                await patchConversation(conv.id, {
                    ...(myDigits && (phone === myDigits || chatId === `${myDigits}@c.us`) ? { is_self: true } : {}),
                    ...(chat.isGroup ? { is_group: true, name: chat.name || null, participants_count: c.groupMetadata?.participants?.length ?? null } : {}),
                    unread_count: chat.unreadCount ?? 0,
                    pinned: !!c.pinned,
                    archived: !!c.archived,
                    muted_until: c.isMuted ? (c.muteExpiration && c.muteExpiration > 0 ? new Date(c.muteExpiration * 1000).toISOString() : "infinity") : null,
                }).catch(() => undefined);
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
        // alongside: every chat's saved name, profile name and photo
        void (async () => {
            await backfillGroupSenders(client).catch(() => 0);
            const checked = await refreshDueContacts(client, 0, 5000).catch(() => 0);
            log.info(`[Inbox] sync contacts: names and photos checked for ${checked} chats`);
        })();
    } catch (error) {
        fail(res, error);
    }
});

export default router;
