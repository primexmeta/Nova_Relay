import type { Client, Message } from "whatsapp-web.js";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { log } from "../../../config/src/logger";
import {
    attachWebMedia,
    backfillGroupSenders,
    ensureConversation,
    getConversation,
    isSystemMessage,
    patchConversation,
    recordWebMessage,
    refreshContact,
    refreshDueContacts,
    type ConversationRow,
} from "../../../inbox";

// Inbox changes that send nothing to anyone: start a conversation, rename / open / close / list it, import chats.
// Shared by /v1/inbox/start, /update, /sync and the wa_start_conversation, wa_update_conversation, wa_import_chats tools.

export interface StartConversationInput {
    /** a phone number, any format (8+ digits) */
    phone?: string;
    /** your own name for the contact */
    name?: string;
    /** a WhatsApp id instead of a phone: 123…@c.us or a private 123…@lid */
    chat_id?: string;
    push_name?: string;
    phone_number?: string;
}

/** Find or create a conversation. Nothing is sent. `client` (optional) refreshes the name and photo. */
export const startConversation = async (input: StartConversationInput, client: Client | null = null): Promise<ServiceResult<ConversationRow>> => {
    const chatId = input.chat_id?.trim();
    if (chatId) {
        if (!/^\d{5,20}@(c\.us|lid)$/.test(chatId)) return errResult("invalid_input", "a valid chat_id is required (digits@c.us or digits@lid)");
        const conv = await ensureConversation("web", chatId, { pushName: input.push_name ?? null }, input.phone_number ?? null);
        if (!conv) return errResult("internal", "Could not create the conversation");
        if (client) await Promise.race([refreshContact(client, conv), new Promise((r) => setTimeout(r, 8000))]).catch(() => undefined);
        return okResult((await getConversation(conv.id)) ?? conv);
    }
    const digits = String(input.phone ?? "").replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 20) return errResult("invalid_input", "a valid phone is required (8 to 20 digits, with country code)");
    const conv = await ensureConversation("web", `${digits}@c.us`, { customName: typeof input.name === "string" ? input.name : null });
    if (!conv) return errResult("internal", "Could not create the conversation");
    return okResult(conv);
};

export interface UpdateConversationInput {
    /** your own name for the contact; "" or null clears it */
    name?: string | null;
    status?: "open" | "closed";
    /** dashboard lists ("Add to list"); replaces the current lists */
    labels?: string[];
}

/** Rename, open/close or set the dashboard lists of a conversation. Nothing is sent. */
export const updateConversation = async (conversationId: string, input: UpdateConversationInput): Promise<ServiceResult<ConversationRow>> => {
    const id = String(conversationId ?? "").trim();
    if (!id) return errResult("invalid_input", "conversation_id is required");
    const patch: { custom_name?: string | null; status?: "open" | "closed"; labels?: string[] } = {};
    if (Array.isArray(input.labels)) {
        patch.labels = [...new Set(input.labels.map((l) => String(l ?? "").trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
    }
    if ("name" in input && input.name !== undefined) patch.custom_name = typeof input.name === "string" ? input.name.trim().slice(0, 120) || null : null;
    if (input.status !== undefined) {
        if (input.status !== "open" && input.status !== "closed") return errResult("invalid_input", "status must be open or closed");
        patch.status = input.status;
    }
    if (!Object.keys(patch).length) return errResult("invalid_input", "Nothing to update: give name, status or labels");
    const conv = await patchConversation(id, patch);
    if (!conv) return errResult("not_found", `No conversation with id ${id}`);
    return okResult(conv);
};

/**
 * Import the phone's chats into the inbox (name, last message, unread count, pinned, archived, muted). Nothing is
 * sent. Answers once the rows are in; files, names and photos are filled in afterwards in the background.
 */
export const importChats = async (client: Client): Promise<ServiceResult<{ synced: number; total: number; media_pending: number }>> => {
    try {
        const chats = (await client.getChats())
            .filter((c) => c.isGroup || c.id._serialized.endsWith("@c.us") || c.id._serialized.endsWith("@lid"))
            .sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0)); // newest first
        // real phone numbers for chats WhatsApp identifies by a private @lid id, looked up in one call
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
        // ten chats at a time: quick, without opening hundreds of database requests at once
        const BATCH = 10;
        for (let i = 0; i < chats.length; i += BATCH) {
            const results = await Promise.all(chats.slice(i, i + BATCH).map(async (chat) => {
                const chatId = chat.id._serialized;
                const phone = phoneOf.get(chatId) ?? null;
                const conv = await ensureConversation("web", chatId, {}, phone);
                if (!conv) return false;
                // the latest message a person actually sent (WhatsApp's own notices are skipped)
                let last = chat.lastMessage && !isSystemMessage(String(chat.lastMessage.type)) ? chat.lastMessage : null;
                if (!last) {
                    const recent = await chat.fetchMessages({ limit: 15 }).catch(() => []);
                    last = [...recent].reverse().find((m) => !isSystemMessage(String(m.type))) ?? null;
                }
                if (last) {
                    // the row now; the file (photo, video, voice note) after we answer
                    await recordWebMessage(last, null, phone, { skipDownload: true }).catch(() => undefined);
                    if (last.hasMedia) needMedia.push(last);
                }
                // unread as WhatsApp counts it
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

        // files in the background, three at a time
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

        return okResult({ synced, total: chats.length, media_pending: needMedia.length });
    } catch (error) {
        return errResult("internal", error instanceof Error ? error.message : String(error));
    }
};

/**
 * Load a chat's older messages from the phone into the inbox (WhatsApp Web keeps only the newest ones until asked).
 * `limit` is how many of the newest messages to have in total; the phone is asked for earlier ones until it has
 * that many or the chat starts. Nothing is sent, and the chat's unread count is left as it was. Files follow in
 * the background.
 */
/** The most messages one chat's history is fetched from the phone. */
const HISTORY_CAP = 3000;

export const loadChatHistory = async (
    client: Client,
    conversationId: string,
    limit = 100,
): Promise<ServiceResult<{ fetched: number; more: boolean }>> => {
    const conv = await getConversation(String(conversationId ?? "").trim());
    if (!conv) return errResult("not_found", "Conversation not found");
    if (conv.channel !== "web") return errResult("invalid_input", "History can be loaded for WhatsApp Web chats only");
    const want = Math.min(Math.max(Math.floor(Number(limit) || 100), 20), HISTORY_CAP);
    try {
        const chat = await client.getChatById(conv.chat_id);
        const messages = await chat.fetchMessages({ limit: want });
        const needMedia: Message[] = [];
        // newest first: older rows then arrive "late" and leave the chat's last message and unread count alone
        for (const m of [...messages].sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0))) {
            await recordWebMessage(m, null, conv.phone ?? null, { skipDownload: true }).catch(() => undefined);
            if (m.hasMedia) needMedia.push(m);
        }
        // the newest message may have counted as unread when the chat was empty here; keep WhatsApp's own count
        await patchConversation(conv.id, { unread_count: conv.unread_count }).catch(() => undefined);
        void (async () => {
            for (let i = 0; i < needMedia.length; i += 3) {
                await Promise.all(needMedia.slice(i, i + 3).map((m) => attachWebMedia(m).catch(() => false)));
            }
        })();
        // at the cap the phone is not asked again: the same newest HISTORY_CAP messages would come back
        return okResult({ fetched: messages.length, more: messages.length >= want && want < HISTORY_CAP });
    } catch (error) {
        return errResult("internal", error instanceof Error ? error.message : String(error));
    }
};
