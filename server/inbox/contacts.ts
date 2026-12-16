// Contact details for the inbox: names and profile photos, kept in step with WhatsApp.
//
// WhatsApp sends no event when someone changes their photo or name, so a chat is re-checked
//   - when it is opened in the dashboard (at most every 2 minutes), or its photo fails to load there,
//   - when a message arrives from it (at most hourly),
//   - by a background round every 15 minutes for chats not checked in the last 6 hours.
// A photo is copied to Storage (WhatsApp's own links expire); avatar_source keeps WhatsApp's file path,
// which changes when the photo does, so an unchanged photo is not downloaded again.

import type { Client } from "whatsapp-web.js";
import { log, db } from "../config";
import { uploadMedia } from "./media";
import { conversationsDueForAvatar, patchConversation, realName, setConversationAvatar, type ConversationPatch, type ConversationRow } from "./store";

const BUCKET = "whatsapp-media";
const inFlight = new Set<string>();

const sourceOf = (url: string) => {
    try {
        return new URL(url).pathname;
    } catch {
        return url;
    }
};

const storagePathOf = (publicUrl: string | null) => {
    const marker = `/files/${BUCKET}/`;
    const i = publicUrl?.indexOf(marker) ?? -1;
    return publicUrl && i >= 0 ? decodeURIComponent(publicUrl.slice(i + marker.length)) : null;
};

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
    Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/**
 * The contact's "About". WhatsApp Web now serves it as a text status keyed by the private @lid id (the library's
 * getAbout calls a function WhatsApp removed), so a phone-number chat is first mapped to its @lid.
 */
export const fetchAbout = async (client: Client, chatId: string): Promise<{ text: string | null; setAt: string | null } | null> => {
    let lid = chatId.endsWith("@lid") ? chatId : null;
    if (!lid) {
        const pairs = await withTimeout(client.getContactLidAndPhone([chatId]), 6_000);
        lid = (pairs?.[0] as { lid?: string } | undefined)?.lid ?? null;
    }
    if (!lid || !client.pupPage) return null;
    const res = await withTimeout(client.pupPage.evaluate(async (id: string) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any -- WhatsApp Web's own modules have no types
        const w = window as unknown as { require: (m: string) => any };
        const wid = w.require("WAWebWidFactory").createWid(id);
        const r = await w.require("WAWebContactTextStatusBridge").getTextStatus(wid);
        return r ? { text: typeof r.text === "string" ? r.text : null, t: Number(r.lastUpdateTime) || 0 } : null;
    }, lid), 8_000);
    if (!res) return null;
    const text = res.text?.trim() || null;
    return { text, setAt: text && res.t > 0 ? new Date(res.t * 1000).toISOString() : null };
};

/** The parts of a business profile worth showing, as plain JSON. */
const businessProfileOf = (bp: Record<string, unknown>) => {
    const categories = Array.isArray(bp.categories) ? (bp.categories as { localized_display_name?: string }[]).map((c) => c?.localized_display_name).filter(Boolean) : [];
    const websites = Array.isArray(bp.website) ? (bp.website as unknown[]).map((w) => (typeof w === "string" ? w : (w as { url?: string })?.url)).filter(Boolean) : [];
    return {
        description: typeof bp.description === "string" ? bp.description : null,
        categories,
        email: typeof bp.email === "string" ? bp.email : null,
        websites,
        address: typeof bp.address === "string" ? bp.address : null,
    };
};

/** Pinned / archived / muted, read from the phone's copy of the chat. */
export const chatFlags = async (client: Client, conv: Pick<ConversationRow, "chat_id" | "pinned" | "archived" | "muted_until">): Promise<ConversationPatch> => {
    const chat = await withTimeout(client.getChatById(conv.chat_id), 8_000);
    if (!chat) return {};
    const c = chat as unknown as { pinned?: boolean; archived?: boolean; isMuted?: boolean; muteExpiration?: number };
    const patch: ConversationPatch = {};
    if (!!c.pinned !== conv.pinned) patch.pinned = !!c.pinned;
    if (!!c.archived !== conv.archived) patch.archived = !!c.archived;
    const mutedUntil = c.isMuted ? (c.muteExpiration && c.muteExpiration > 0 ? new Date(c.muteExpiration * 1000).toISOString() : "infinity") : null;
    const same = mutedUntil === conv.muted_until || (mutedUntil && conv.muted_until && Math.abs(new Date(mutedUntil).getTime() - new Date(conv.muted_until).getTime()) < 2000);
    if (!same) patch.muted_until = mutedUntil;
    return patch;
};

/**
 * Re-reads one chat's names and photo from WhatsApp and stores what changed.
 * `minAgeMs`: skip when the chat was checked more recently than this.
 */
export const refreshContact = async (client: Client, conv: ConversationRow, minAgeMs = 0): Promise<void> => {
    if (minAgeMs && conv.avatar_checked_at && Date.now() - new Date(conv.avatar_checked_at).getTime() < minAgeMs) return;
    if (inFlight.has(conv.id)) return;
    inFlight.add(conv.id);
    try {
        if (conv.is_group || conv.chat_id.endsWith("@g.us")) {
            // a group: its subject, description and member count
            const chat = await withTimeout(client.getChatById(conv.chat_id), 10_000);
            const meta = (chat as unknown as { groupMetadata?: { desc?: string; participants?: unknown[] } } | null)?.groupMetadata;
            const patch: ConversationPatch = { is_group: true };
            if (chat?.name && chat.name !== conv.name) patch.name = chat.name;
            if ((meta?.desc ?? null) !== conv.group_description) patch.group_description = meta?.desc ?? null;
            if (meta?.participants && meta.participants.length !== conv.participants_count) patch.participants_count = meta.participants.length;
            Object.assign(patch, await chatFlags(client, conv));
            await patchConversation(conv.id, patch);
        }
        // names: saved contact name or business name, and their own profile name
        const contact = conv.is_group || conv.chat_id.endsWith("@g.us") ? null : await withTimeout(client.getContactById(conv.chat_id), 10_000);
        if (contact) {
            const c = contact as unknown as { name?: string; pushname?: string; verifiedName?: string; isMyContact?: boolean };
            const name = realName(c.isMyContact ? c.name : null) ?? realName(c.verifiedName);
            const pushName = realName(c.pushname);
            const patch: ConversationPatch = {};
            if (name !== conv.name && (name || c.isMyContact === false)) patch.name = name;
            if (pushName && pushName !== conv.push_name) patch.push_name = pushName;
            const isMe = !!(contact as unknown as { isMe?: boolean }).isMe;
            if (isMe !== conv.is_self) patch.is_self = isMe;
            // About line and business profile
            const about = await fetchAbout(client, conv.chat_id);
            if (about && about.text !== conv.about) { patch.about = about.text; patch.about_set_at = about.setAt; }
            const isBusiness = !!(contact as unknown as { isBusiness?: boolean }).isBusiness;
            if (isBusiness !== conv.is_business) patch.is_business = isBusiness;
            const bp = (contact as unknown as { businessProfile?: Record<string, unknown> }).businessProfile;
            if (isBusiness && bp) patch.business_profile = businessProfileOf(bp);
            // chat flags as they are on the phone
            Object.assign(patch, await chatFlags(client, conv));
            if (Object.keys(patch).length) await patchConversation(conv.id, patch);
        }

        // photo
        const url = await withTimeout(client.getProfilePicUrl(conv.chat_id), 10_000);
        if (!url) {
            // no photo, or hidden from us: drop the old one
            if (conv.avatar_url) {
                const old = storagePathOf(conv.avatar_url);
                if (old) await db.storage.from(BUCKET).remove([old]).catch(() => undefined);
            }
            await setConversationAvatar(conv.id, { avatar_url: null, avatar_source: null });
            return;
        }
        const source = sourceOf(url);
        if (source === conv.avatar_source && conv.avatar_url) {
            await setConversationAvatar(conv.id, {});
            return;
        }
        const res = await withTimeout(fetch(url), 15_000);
        if (!res || !res.ok) {
            await setConversationAvatar(conv.id, {});
            return;
        }
        const mime = res.headers.get("content-type") || "image/jpeg";
        const bytes = new Uint8Array(await res.arrayBuffer());
        const stored = await uploadMedia(bytes, mime, `avatar-${conv.chat_id.split("@")[0]}`, "avatar.jpg");
        if (!stored) return;
        const old = storagePathOf(conv.avatar_url);
        await setConversationAvatar(conv.id, { avatar_url: stored, avatar_source: source });
        if (old) await db.storage.from(BUCKET).remove([old]).catch(() => undefined);
    } catch (e) {
        log.error(`[Inbox] contact refresh ${conv.chat_id}: ${e instanceof Error ? e.message : e}`);
    } finally {
        inFlight.delete(conv.id);
    }
};

/** A round of refreshes for chats not checked within `maxAgeMs`, a few at a time. Returns how many were checked. */
export const refreshDueContacts = async (client: Client, maxAgeMs: number, limit: number): Promise<number> => {
    const due = await conversationsDueForAvatar(new Date(Date.now() - maxAgeMs), limit);
    for (let i = 0; i < due.length; i += 4) {
        await Promise.all(due.slice(i, i + 4).map((c) => refreshContact(client, c)));
    }
    return due.length;
};

let timer: ReturnType<typeof setInterval> | null = null;

/** Starts the 15-minute background round (once). */
export const startContactRefresh = (getClient: () => Client | null) => {
    if (timer) return;
    const run = async () => {
        const client = getClient();
        if (!client) return;
        const n = await refreshDueContacts(client, 6 * 3600_000, 80).catch(() => 0);
        if (n) log.info(`[Inbox] refreshed names and photos of ${n} chats`);
    };
    timer = setInterval(run, 15 * 60_000);
    setTimeout(run, 60_000);
};

// ─── group senders ───────────────────────────────────────────────────────────

const senderNames = new Map<string, string | null>();

/**
 * The name to show above a group message: your name for them, their saved or profile name, else their number.
 * WhatsApp's private @lid ids are never shown (they look like phone numbers but are not).
 */
export const groupSenderName = async (client: Client | null, authorId: string, notifyName?: string | null): Promise<string | null> => {
    if (senderNames.has(authorId)) return senderNames.get(authorId) ?? notifyName ?? null;
    let name: string | null = null;
    const { data } = await db.from("wa_conversations").select("custom_name, name, push_name, phone").eq("chat_id", authorId).maybeSingle();
    if (data) name = data.custom_name || data.name || (data.push_name ? `~${data.push_name}` : null) || (data.phone ? `+${data.phone}` : null);
    if (!name && client) {
        const c = await withTimeout(client.getContactById(authorId), 5_000);
        const number = (c as unknown as { number?: string } | null)?.number;
        name = c?.name || (c?.pushname ? `~${c.pushname}` : null) || (number && !authorId.endsWith("@lid") ? `+${number}` : null);
        if (!name && authorId.endsWith("@lid")) {
            const pairs = await withTimeout(client.getContactLidAndPhone([authorId]), 5_000);
            const pn = (pairs?.[0] as { pn?: string } | undefined)?.pn;
            if (pn) name = `+${pn.split("@")[0]}`;
        }
    }
    if (!name && notifyName) name = `~${notifyName}`;
    if (!name && authorId.endsWith("@c.us")) name = `+${authorId.split("@")[0]}`;
    senderNames.set(authorId, name);
    return name;
};

/** Fixes group messages stored with a private id as the sender name (older syncs). */
export const backfillGroupSenders = async (client: Client): Promise<number> => {
    const { data } = await db.from("wa_messages").select("sender_id").like("sender_id", "%@lid").like("sender_name", "+%").limit(5000);
    const ids = [...new Set((data ?? []).map((r: { sender_id: string }) => r.sender_id))];
    let fixed = 0;
    for (const id of ids) {
        const name = await groupSenderName(client, id);
        const { error } = await db.from("wa_messages").update({ sender_name: name }).eq("sender_id", id).like("sender_name", "+%");
        // the chat list preview ("Name: message") follows
        await db.from("wa_conversations").update({ last_message_sender: name }).eq("is_group", true).eq("last_message_sender", `+${id.split("@")[0]}`);
        if (!error) fixed++;
    }
    if (ids.length) log.info(`[Inbox] group sender names fixed for ${fixed} people`);
    return fixed;
};

// ─── group sender photos ─────────────────────────────────────────────────────

export type SenderInfo = { name: string | null; phone: string | null; avatar_url: string | null };
const senderInfo = new Map<string, { at: number; info: SenderInfo }>();
const SENDER_TTL = 6 * 3600_000;

/** Photo, name and number of group members, for the avatar beside their messages. Saved chats come from the database. */
export const lookupSenders = async (client: Client | null, ids: string[]): Promise<Record<string, SenderInfo>> => {
    const out: Record<string, SenderInfo> = {};
    const todo = ids.filter((id) => { const c = senderInfo.get(id); if (c && Date.now() - c.at < SENDER_TTL) { out[id] = c.info; return false } return true });
    if (!todo.length) return out;
    const { data } = await db.from("wa_conversations").select("chat_id, custom_name, name, push_name, phone, avatar_url").in("chat_id", todo);
    const known = new Map((data ?? []).map((r: { chat_id: string }) => [r.chat_id, r as { chat_id: string; custom_name: string | null; name: string | null; push_name: string | null; phone: string | null; avatar_url: string | null }]));
    let phones = new Map<string, string>();
    const lids = todo.filter((id) => id.endsWith("@lid") && !known.get(id)?.phone);
    if (client && lids.length) {
        const pairs = await withTimeout(client.getContactLidAndPhone(lids), 8_000);
        phones = new Map((pairs ?? []).filter((p) => p?.lid && p?.pn).map((p) => [p.lid, String(p.pn).split("@")[0]!]));
    }
    let next = 0;
    const work = async () => {
        while (next < todo.length) {
            const id = todo[next++]!;
            const row = known.get(id);
            const phone = row?.phone ?? phones.get(id) ?? (id.endsWith("@c.us") ? id.split("@")[0]! : null);
            let avatar = row?.avatar_url ?? null;
            if (!avatar && client) avatar = (await withTimeout(client.getProfilePicUrl(id), 6_000)) || null;
            const name = row ? (row.custom_name || row.name || (row.push_name ? `~${row.push_name}` : null)) : await groupSenderName(client, id);
            const info = { name, phone, avatar_url: avatar };
            senderInfo.set(id, { at: Date.now(), info });
            out[id] = info;
        }
    };
    await Promise.all([work(), work(), work(), work()]);
    return out;
};

// ─── a group member's profile ────────────────────────────────────────────────

export type PersonProfile = {
    chat_id: string;
    name: string | null;
    push_name: string | null;
    phone: string | null;
    avatar_url: string | null;
    about: string | null;
    about_set_at: string | null;
    is_business: boolean;
    business_profile: ReturnType<typeof businessProfileOf> | null;
    is_self: boolean;
    common_groups: { id: string; name: string; participants: number | null }[];
};

/**
 * Who a group member is, for their profile panel. When you already have a chat with them the dashboard shows that
 * chat's Contact info, so only the chat id comes back; otherwise their details are read live from WhatsApp, without
 * adding a chat to the list.
 */
export const lookupPerson = async (client: Client | null, id: string): Promise<{ conversation_id: string } | { person: PersonProfile }> => {
    // the same person can be addressed by number (@c.us) or private id (@lid)
    let phone: string | null = id.endsWith("@c.us") ? id.split("@")[0]! : null;
    let lid: string | null = id.endsWith("@lid") ? id : null;
    if (client) {
        const pair = (await withTimeout(client.getContactLidAndPhone([id]), 6_000))?.[0] as { lid?: string; pn?: string } | undefined;
        if (pair?.pn) phone = String(pair.pn).split("@")[0]!;
        if (pair?.lid) lid = pair.lid;
    }
    const ids = [...new Set([id, lid, phone ? `${phone}@c.us` : null].filter(Boolean) as string[])];
    let q = db.from("wa_conversations").select("id, chat_id").eq("is_group", false);
    q = phone ? q.or(`chat_id.in.(${ids.join(",")}),phone.eq.${phone}`) : q.in("chat_id", ids);
    const { data } = await q.limit(1);
    if (data?.[0]) return { conversation_id: (data[0] as { id: string }).id };

    const person: PersonProfile = {
        chat_id: lid ?? id, name: null, push_name: null, phone, avatar_url: null, about: null, about_set_at: null,
        is_business: false, business_profile: null, is_self: false, common_groups: [],
    };
    if (!client) {
        person.push_name = await groupSenderName(null, id).then((n) => (n?.startsWith("~") ? n.slice(1) : null));
        return { person };
    }
    const contact = await withTimeout(client.getContactById(id), 10_000);
    if (contact) {
        const c = contact as unknown as { name?: string; pushname?: string; verifiedName?: string; isMyContact?: boolean; isBusiness?: boolean; isMe?: boolean; businessProfile?: Record<string, unknown> };
        person.name = realName(c.isMyContact ? c.name : null) ?? realName(c.verifiedName);
        person.push_name = realName(c.pushname);
        person.is_business = !!c.isBusiness;
        person.is_self = !!c.isMe;
        if (c.isBusiness && c.businessProfile) person.business_profile = businessProfileOf(c.businessProfile);
    }
    const [about, avatar, groups] = await Promise.all([
        fetchAbout(client, id),
        withTimeout(client.getProfilePicUrl(id), 8_000),
        contact ? withTimeout(contact.getCommonGroups(), 8_000) : Promise.resolve(null),
    ]);
    person.about = about?.text ?? null;
    person.about_set_at = about?.setAt ?? null;
    person.avatar_url = avatar || null;
    person.common_groups = await Promise.all(((groups ?? []) as { _serialized: string }[]).slice(0, 30).map(async (g) => {
        const chat = await withTimeout(client.getChatById(g._serialized), 6_000);
        return { id: g._serialized, name: chat?.name ?? "Group", participants: (chat as unknown as { participants?: unknown[] } | null)?.participants?.length ?? null };
    }));
    if (!person.name && !person.push_name) {
        const n = await groupSenderName(client, id);
        person.push_name = n?.startsWith("~") ? n.slice(1) : null;
    }
    return { person };
};
