// Parsing of Meta "messages" webhooks into channel-neutral events. Pure — no I/O.
// Reference: WhatsApp Business Platform → Webhooks → messages field.

import { createHmac, timingSafeEqual } from "node:crypto";
import { chatIdOf } from "../types";

export type MetaIncoming =
    | { kind: "text"; id: string; chatId: string; name?: string; text: string; timestamp: number }
    /** a tap on a reply button / list row we sent; `rowId` is the option index, `title` the (possibly shortened) label */
    | { kind: "menu_reply"; id: string; chatId: string; name?: string; menuMessageId?: string; rowId: string; title: string; timestamp: number }
    | { kind: "media"; id: string; chatId: string; name?: string; mediaType: string; caption: string; mediaId?: string; mime?: string; filename?: string; timestamp: number }
    | { kind: "other"; id: string; chatId: string; name?: string; type: string; timestamp: number };

export interface MetaStatus { id: string; recipient: string; status: string; timestamp: number }

export interface ParsedWebhook {
    phoneNumberId?: string;
    messages: MetaIncoming[];
    statuses: MetaStatus[];
}

const MEDIA_TYPES = new Set(["image", "video", "audio", "document", "sticker"]);

/** Turns one webhook POST body into incoming messages (across all entries/changes). */
export const parseMetaWebhook = (body: unknown): ParsedWebhook => {
    const out: ParsedWebhook = { messages: [], statuses: [] };
    const b = body as { object?: string; entry?: unknown[] } | null;
    if (!b || b.object !== "whatsapp_business_account" || !Array.isArray(b.entry)) return out;

    for (const entry of b.entry as Array<{ changes?: unknown[] }>) {
        for (const change of (entry.changes ?? []) as Array<{ field?: string; value?: any }>) {
            if (change.field !== "messages" || !change.value) continue;
            const v = change.value;
            out.phoneNumberId = out.phoneNumberId ?? v.metadata?.phone_number_id;
            const names = new Map<string, string>();
            for (const c of v.contacts ?? []) if (c?.wa_id && c?.profile?.name) names.set(String(c.wa_id), String(c.profile.name));

            for (const m of v.messages ?? []) {
                if (!m?.id || !m?.from) continue;
                const chatId = chatIdOf(String(m.from));
                const base = { id: String(m.id), chatId, name: names.get(String(m.from)), timestamp: Number(m.timestamp) || Math.floor(Date.now() / 1000) };
                const type = String(m.type ?? "");
                if (type === "text" && typeof m.text?.body === "string") {
                    out.messages.push({ kind: "text", ...base, text: m.text.body });
                } else if (type === "interactive" && (m.interactive?.type === "button_reply" || m.interactive?.type === "list_reply")) {
                    const r = m.interactive.button_reply ?? m.interactive.list_reply ?? {};
                    out.messages.push({ kind: "menu_reply", ...base, menuMessageId: m.context?.id, rowId: String(r.id ?? ""), title: String(r.title ?? "") });
                } else if (type === "button" && typeof m.button?.text === "string") {
                    // quick-reply button of a template message — treat the label as typed text
                    out.messages.push({ kind: "text", ...base, text: m.button.text });
                } else if (MEDIA_TYPES.has(type)) {
                    out.messages.push({
                        kind: "media", ...base, mediaType: type, caption: String(m[type]?.caption ?? ""),
                        mediaId: m[type]?.id ? String(m[type].id) : undefined, mime: m[type]?.mime_type ? String(m[type].mime_type) : undefined,
                        filename: m[type]?.filename ? String(m[type].filename) : undefined,
                    });
                } else {
                    out.messages.push({ kind: "other", ...base, type });
                }
            }
            for (const s of v.statuses ?? []) {
                if (s?.id && s?.status) out.statuses.push({ id: String(s.id), recipient: String(s.recipient_id ?? ""), status: String(s.status), timestamp: Number(s.timestamp) || 0 });
            }
        }
    }
    return out;
};

/** X-Hub-Signature-256 check ("sha256=<hex hmac of raw body with the app secret>"). */
export const verifySignature = (appSecret: string, rawBody: string | Uint8Array, header: string | undefined): boolean => {
    if (!appSecret) return true;
    if (!header?.startsWith("sha256=")) return false;
    const expected = createHmac("sha256", appSecret).update(rawBody).digest("hex");
    const given = header.slice("sha256=".length);
    if (given.length !== expected.length) return false;
    return timingSafeEqual(Buffer.from(given, "utf8"), Buffer.from(expected, "utf8"));
};

/** Small LRU of message ids — Meta re-delivers when we are slow to answer. */
export const makeDeduper = (max = 5000) => {
    const seen = new Set<string>();
    return (id: string): boolean => {
        if (seen.has(id)) return false;
        seen.add(id);
        if (seen.size > max) {
            const first = seen.values().next().value;
            if (first !== undefined) seen.delete(first);
        }
        return true;
    };
};
