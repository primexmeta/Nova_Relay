// Contact details for the inbox: names and profile photos, kept in step with WhatsApp.
//
// WhatsApp sends no event when someone changes their photo or name, so a chat is re-checked
//   - when it is opened in the dashboard (at most every 10 minutes),
//   - when a message arrives from it (at most hourly),
//   - by a background round every 30 minutes for chats not checked in the last 12 hours.
// A photo is copied to Storage (WhatsApp's own links expire); avatar_source keeps WhatsApp's file path,
// which changes when the photo does, so an unchanged photo is not downloaded again.

import type { Client } from "whatsapp-web.js";
import { log, supabaseAdmin as supabase } from "../config";
import { uploadMedia } from "./media";
import { conversationsDueForAvatar, patchConversation, realName, setConversationAvatar, type ConversationRow } from "./store";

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
    const marker = `/storage/v1/object/public/${BUCKET}/`;
    const i = publicUrl?.indexOf(marker) ?? -1;
    return publicUrl && i >= 0 ? decodeURIComponent(publicUrl.slice(i + marker.length)) : null;
};

const withTimeout = <T>(p: Promise<T>, ms: number): Promise<T | null> =>
    Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/**
 * Re-reads one chat's names and photo from WhatsApp and stores what changed.
 * `minAgeMs`: skip when the chat was checked more recently than this.
 */
export const refreshContact = async (client: Client, conv: ConversationRow, minAgeMs = 0): Promise<void> => {
    if (minAgeMs && conv.avatar_checked_at && Date.now() - new Date(conv.avatar_checked_at).getTime() < minAgeMs) return;
    if (inFlight.has(conv.id)) return;
    inFlight.add(conv.id);
    try {
        // names: saved contact name or business name, and their own profile name
        const contact = await withTimeout(client.getContactById(conv.chat_id), 10_000);
        if (contact) {
            const c = contact as unknown as { name?: string; pushname?: string; verifiedName?: string; isMyContact?: boolean };
            const name = realName(c.isMyContact ? c.name : null) ?? realName(c.verifiedName);
            const pushName = realName(c.pushname);
            const patch: { name?: string | null; push_name?: string | null } = {};
            if (name !== conv.name && (name || c.isMyContact === false)) patch.name = name;
            if (pushName && pushName !== conv.push_name) patch.push_name = pushName;
            if (Object.keys(patch).length) await patchConversation(conv.id, patch);
        }

        // photo
        const url = await withTimeout(client.getProfilePicUrl(conv.chat_id), 10_000);
        if (!url) {
            // no photo, or hidden from us: drop the old one
            if (conv.avatar_url) {
                const old = storagePathOf(conv.avatar_url);
                if (old) await supabase.storage.from(BUCKET).remove([old]).catch(() => undefined);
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
        if (old) await supabase.storage.from(BUCKET).remove([old]).catch(() => undefined);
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

/** Starts the 30-minute background round (once). */
export const startContactRefresh = (getClient: () => Client | null) => {
    if (timer) return;
    const run = async () => {
        const client = getClient();
        if (!client) return;
        const n = await refreshDueContacts(client, 12 * 3600_000, 60).catch(() => 0);
        if (n) log.info(`[Inbox] refreshed names and photos of ${n} chats`);
    };
    timer = setInterval(run, 30 * 60_000);
    setTimeout(run, 60_000);
};
