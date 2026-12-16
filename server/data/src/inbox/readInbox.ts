import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

// Read side of the dashboard inbox (wa_conversations, wa_messages), for /v1/inbox/* GET routes and the wa_* inbox tools.
// Nothing here writes or talks to WhatsApp.

const CONV_COLS =
    "id, channel, chat_id, phone, name, push_name, custom_name, last_message_text, last_message_at, last_message_direction, last_message_status, last_message_sender, unread_count, status, labels, blocked, avatar_url, about, is_business, pinned, archived, muted_until, is_group, participants_count, group_description, is_self, favorite, created_at, updated_at";
const MSG_COLS =
    "id, conversation_id, chat_id, direction, type, body, media_url, media_mime, media_name, media_size, is_voice, status, wa_message_id, sender_name, sender_id, error, quoted_wa_id, quoted_body, quoted_type, quoted_from_me, reactions, edited_at, starred, deleted_at, created_at";

export type Row = Record<string, unknown>;

/** Escape % and _ for a LIKE pattern. */
const likeEscape = (s: string) => s.replace(/[\\%_]/g, "\\$&");
/** Text safe inside a PostgREST or() filter string: no commas, brackets or wildcards. */
const orSafe = (s: string) => s.replace(/[,()%_\\*"]/g, " ").trim();

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

const checkLimit = (limit: number | undefined, def: number, max: number): number | string => {
    const n = limit ?? def;
    if (!Number.isInteger(n) || n < 1 || n > max) return `limit must be a whole number from 1 to ${max}`;
    return n;
};

export interface ListConversationsOptions {
    /** only chats with unread messages */
    unread?: boolean;
    /** true = archived only, false = not archived; unset = both */
    archived?: boolean;
    favorite?: boolean;
    pinned?: boolean;
    is_group?: boolean;
    blocked?: boolean;
    /** a dashboard list name ("Add to list") */
    label?: string;
    status?: "open" | "closed";
    /** name, saved name, profile name, phone or chat id */
    search?: string;
    limit?: number;
    offset?: number;
}

/** Inbox chat list, newest activity first. */
export const listConversations = async (
    opts: ListConversationsOptions = {}
): Promise<ServiceResult<{ conversations: Row[]; total: number; limit: number; offset: number }>> => {
    const limit = checkLimit(opts.limit, 50, 500);
    if (typeof limit === "string") return errResult("invalid_input", limit);
    const offset = opts.offset ?? 0;
    if (!Number.isInteger(offset) || offset < 0) return errResult("invalid_input", "offset must be 0 or more");
    if (opts.status && opts.status !== "open" && opts.status !== "closed") return errResult("invalid_input", "status must be open or closed");

    let q = getDb().from("wa_conversations").select(CONV_COLS, { count: "exact" });
    if (opts.unread === true) q = q.gt("unread_count", 0);
    if (opts.unread === false) q = q.eq("unread_count", 0);
    if (typeof opts.archived === "boolean") q = q.eq("archived", opts.archived);
    if (typeof opts.favorite === "boolean") q = q.eq("favorite", opts.favorite);
    if (typeof opts.pinned === "boolean") q = q.eq("pinned", opts.pinned);
    if (typeof opts.is_group === "boolean") q = q.eq("is_group", opts.is_group);
    if (typeof opts.blocked === "boolean") q = q.eq("blocked", opts.blocked);
    if (opts.status) q = q.eq("status", opts.status);
    if (opts.label?.trim()) q = q.contains("labels", [opts.label.trim()]);
    const term = opts.search ? orSafe(opts.search) : "";
    if (term) {
        const p = `%${term}%`;
        q = q.or(`name.ilike.${p},custom_name.ilike.${p},push_name.ilike.${p},phone.ilike.${p},chat_id.ilike.${p}`);
    }
    const { data, error, count } = await q
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .order("id") // a stable order for chats with the same (or no) last message time, so pages don't repeat or skip
        .range(offset, offset + limit - 1);
    if (error) return errResult("internal", error.message);
    return okResult({ conversations: (data ?? []) as Row[], total: count ?? 0, limit, offset });
};

/** One inbox conversation by its id (the wa_conversations row id) or its WhatsApp chat id (…@c.us / …@g.us / …@lid). */
export const getInboxConversation = async (idOrChatId: string): Promise<ServiceResult<Row>> => {
    const id = String(idOrChatId ?? "").trim();
    if (!id) return errResult("invalid_input", "conversation id is required");
    const col = id.includes("@") ? "chat_id" : "id";
    const { data, error } = await getDb().from("wa_conversations").select(CONV_COLS).eq(col, id).limit(1).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No conversation with id ${id}`);
    return okResult(data as Row);
};

/** created_at of a cursor: an ISO time as is, or a message id looked up. */
const cursorTime = async (cursor: string, conversationId: string): Promise<string | null | "bad"> => {
    if (ISO.test(cursor)) return Number.isNaN(Date.parse(cursor)) ? "bad" : new Date(cursor).toISOString();
    const { data } = await getDb().from("wa_messages").select("created_at").eq("id", cursor).eq("conversation_id", conversationId).maybeSingle();
    return data ? String(data.created_at) : null;
};

export interface ListMessagesOptions {
    /** a message id or ISO time: messages older than it */
    before?: string;
    /** a message id or ISO time: messages newer than it */
    after?: string;
    limit?: number;
}

/**
 * A conversation's messages, oldest first within the page. Without a cursor: the newest `limit` messages.
 * `next_before` pages further back; `next_after` pages forward (null when there is nothing more that way).
 */
export const listConversationMessages = async (
    conversationId: string,
    opts: ListMessagesOptions = {}
): Promise<ServiceResult<{ conversation_id: string; messages: Row[]; next_before: string | null; next_after: string | null }>> => {
    const limit = checkLimit(opts.limit, 50, 200);
    if (typeof limit === "string") return errResult("invalid_input", limit);
    if (opts.before && opts.after) return errResult("invalid_input", "Use before or after, not both");
    const conv = await getInboxConversation(conversationId);
    if (conv.error !== undefined) return conv;
    const convId = String(conv.data.id);

    const base = () => getDb().from("wa_messages").select(MSG_COLS).eq("conversation_id", convId);
    let q = base();
    const forward = Boolean(opts.after);
    const cursor = opts.before ?? opts.after;
    // messages imported from the phone often share one created_at (whole seconds): ordered by (created_at, id), the
    // rows with the cursor's own time on the far side of the cursor message belong to the page too
    let sameTime: Row[] = [];
    if (cursor) {
        const at = await cursorTime(cursor, convId);
        if (at === "bad") return errResult("invalid_input", "before/after must be a message id or an ISO time");
        if (at === null) return errResult("not_found", `No message ${cursor} in this conversation`);
        q = forward ? q.gt("created_at", at) : q.lt("created_at", at);
        if (!ISO.test(cursor)) {
            const tie = base().eq("created_at", at);
            const { data: ties, error: tieError } = await (forward ? tie.gt("id", cursor) : tie.lt("id", cursor))
                .order("id", { ascending: forward }).limit(limit + 1);
            if (tieError) return errResult("internal", tieError.message);
            sameTime = (ties ?? []) as Row[];
        }
    }
    // one extra row tells whether there is more
    const { data, error } = await q.order("created_at", { ascending: forward }).order("id", { ascending: forward }).limit(limit + 1);
    if (error) return errResult("internal", error.message);
    const rows = [...sameTime, ...((data ?? []) as Row[])].slice(0, limit + 1);
    const more = rows.length > limit;
    const page = rows.slice(0, limit);
    const messages = forward ? page : page.reverse();
    const first = messages[0];
    const last = messages[messages.length - 1];
    return okResult({
        conversation_id: convId,
        messages,
        next_before: first && (forward || more) ? String(first.id) : null,
        next_after: last && (forward ? more : Boolean(opts.before)) ? String(last.id) : null,
    });
};

export interface SearchMessagesOptions {
    /** words to find in the message text (needed for kind "text") */
    q?: string;
    /** text (default), media (photos, videos, files, voice notes) or starred */
    kind?: "text" | "media" | "starred";
    /** only this kind of media: image, video, audio, document, sticker */
    media_type?: string;
    /** limit to one conversation (id or chat id) */
    conversation_id?: string;
    limit?: number;
}

/** Search stored messages across the inbox: by text, media or starred. Newest first, with the chat's name on each hit. */
export const searchConversationMessages = async (
    opts: SearchMessagesOptions = {}
): Promise<ServiceResult<{ messages: Row[] }>> => {
    const limit = checkLimit(opts.limit, 50, 200);
    if (typeof limit === "string") return errResult("invalid_input", limit);
    const kind = opts.kind ?? "text";
    if (!["text", "media", "starred"].includes(kind)) return errResult("invalid_input", "kind must be text, media or starred");
    const text = opts.q?.trim() ?? "";
    if (kind === "text" && text.length < 2) return errResult("invalid_input", "q (at least 2 characters) is required to search text");

    let q = getDb().from("wa_messages").select(MSG_COLS).is("deleted_at", null);
    if (opts.conversation_id) {
        const conv = await getInboxConversation(opts.conversation_id);
        if (conv.error !== undefined) return conv;
        q = q.eq("conversation_id", String(conv.data.id));
    }
    if (text) q = q.ilike("body", `%${likeEscape(text)}%`);
    if (kind === "media") {
        q = q.not("media_url", "is", null);
        if (opts.media_type) q = q.eq("type", opts.media_type);
    }
    if (kind === "starred") q = q.eq("starred", true);
    const { data, error } = await q.order("created_at", { ascending: false }).limit(limit);
    if (error) return errResult("internal", error.message);
    const rows = (data ?? []) as Row[];

    // each hit's chat name, read in one go
    const ids = [...new Set(rows.map((r) => String(r.conversation_id)))];
    const names = new Map<string, Row>();
    if (ids.length) {
        const { data: convs } = await getDb().from("wa_conversations").select("id, chat_id, name, custom_name, push_name, phone, is_group").in("id", ids);
        for (const c of (convs ?? []) as Row[]) names.set(String(c.id), c);
    }
    return okResult({
        messages: rows.map((r) => {
            const c = names.get(String(r.conversation_id));
            return { ...r, conversation: c ? { id: c.id, chat_id: c.chat_id, name: c.custom_name ?? c.name ?? c.push_name ?? c.phone ?? null, is_group: c.is_group } : null };
        }),
    });
};
