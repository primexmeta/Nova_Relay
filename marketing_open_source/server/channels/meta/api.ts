// Thin Graph API client for the WhatsApp Business Platform (Cloud API).
// Pure request builders are exported separately so they can be unit-tested.

import { env, log } from "../../config";
import type { MetaApiConfig } from "./config";

export class MetaApiError extends Error {
    constructor(message: string, readonly status: number, readonly code?: number) {
        super(message);
    }
}

const call = async (cfg: MetaApiConfig, method: "GET" | "POST", path: string, body?: unknown): Promise<any> => {
    const res = await fetch(`${env.metaGraphUrl}/${cfg.graph_version}/${path}`, {
        method,
        headers: { Authorization: `Bearer ${cfg.access_token}`, "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json?.error) {
        const e = json?.error ?? {};
        const message = e.message
            ? `Meta API: ${e.message}${e.error_data?.details ? ` — ${e.error_data.details}` : ""}`
            : `Meta API returned ${res.status}`;
        throw new MetaApiError(message, res.status, typeof e.code === "number" ? e.code : undefined);
    }
    return json;
};

export const sendPayload = async (cfg: MetaApiConfig, payload: Record<string, unknown>): Promise<{ id?: string }> => {
    const json = await call(cfg, "POST", `${cfg.phone_number_id}/messages`, {
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...payload,
    });
    return { id: json?.messages?.[0]?.id };
};

export const markRead = async (cfg: MetaApiConfig, messageId: string): Promise<void> => {
    try {
        await call(cfg, "POST", `${cfg.phone_number_id}/messages`, { messaging_product: "whatsapp", status: "read", message_id: messageId });
    } catch (e) {
        log.error(`[meta] mark read: ${e instanceof Error ? e.message : e}`);
    }
};

/** Downloads an incoming media file: the media id resolves to a short-lived URL, fetched with the token. */
export const fetchMedia = async (cfg: MetaApiConfig, mediaId: string): Promise<{ bytes: Uint8Array; mime: string } | null> => {
    const meta = await call(cfg, "GET", mediaId);
    if (!meta?.url) return null;
    const res = await fetch(meta.url, { headers: { Authorization: `Bearer ${cfg.access_token}` }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new MetaApiError(`Meta media download returned ${res.status}`, res.status);
    return { bytes: new Uint8Array(await res.arrayBuffer()), mime: String(meta.mime_type || res.headers.get("content-type") || "application/octet-stream") };
};

/** Uploads a file to Meta (multipart) and returns the media id to send with. */
export const uploadMediaToMeta = async (cfg: MetaApiConfig, bytes: Uint8Array, mime: string, filename: string): Promise<string> => {
    const form = new FormData();
    form.append("messaging_product", "whatsapp");
    form.append("type", mime);
    form.append("file", new Blob([bytes], { type: mime }), filename);
    const res = await fetch(`${env.metaGraphUrl}/${cfg.graph_version}/${cfg.phone_number_id}/media`, {
        method: "POST",
        headers: { Authorization: `Bearer ${cfg.access_token}` },
        body: form,
        signal: AbortSignal.timeout(120_000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json?.error || !json?.id) {
        throw new MetaApiError(json?.error?.message ? `Meta API: ${json.error.message}` : `Meta media upload returned ${res.status}`, res.status, json?.error?.code);
    }
    return String(json.id);
};

/** Block / unblock numbers on the business number (Meta "block_users"). */
export const setBlocked = async (cfg: MetaApiConfig, digits: string[], blocked: boolean): Promise<void> => {
    const url = `${env.metaGraphUrl}/${cfg.graph_version}/${cfg.phone_number_id}/block_users`;
    const res = await fetch(url, {
        method: blocked ? "POST" : "DELETE",
        headers: { Authorization: `Bearer ${cfg.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", block_users: digits.map((user) => ({ user })) }),
        signal: AbortSignal.timeout(20_000),
    });
    const json: any = await res.json().catch(() => ({}));
    if (!res.ok || json?.error) {
        throw new MetaApiError(json?.error?.message ? `Meta API: ${json.error.message}` : `Meta block_users returned ${res.status}`, res.status, json?.error?.code);
    }
};

export interface PhoneInfo {
    id: string;
    display_phone_number?: string;
    verified_name?: string;
    quality_rating?: string;
}

/** Used by the dashboard "Test connection" button. */
export const getPhoneInfo = (cfg: MetaApiConfig): Promise<PhoneInfo> =>
    call(cfg, "GET", `${cfg.phone_number_id}?fields=id,display_phone_number,verified_name,quality_rating`);

// ─── payload builders (pure) ─────────────────────────────────────────────────

export const textPayload = (to: string, body: string, replyTo?: string) => ({
    to,
    type: "text",
    text: { preview_url: false, body: body.slice(0, 4096) },
    ...(replyTo ? { context: { message_id: replyTo } } : {}),
});

export const reactionPayload = (to: string, messageId: string, emoji: string) => ({
    to,
    type: "reaction",
    reaction: { message_id: messageId, emoji },
});

export type MediaKind = "image" | "video" | "audio" | "document";

/** Meta needs the media type up front; guess it from the URL. */
export const mediaKindOf = (url: string): MediaKind => {
    const ext = (new URL(url, "https://x").pathname.split(".").pop() ?? "").toLowerCase();
    if (["jpg", "jpeg", "png", "webp"].includes(ext)) return "image";
    if (["mp4", "3gp", "3gpp"].includes(ext)) return "video";
    if (["mp3", "ogg", "aac", "amr", "m4a", "opus"].includes(ext)) return "audio";
    return "document";
};

/** Media that was uploaded to Meta first (POST /media), the way the dashboard sends attachments. */
export const mediaByIdPayload = (to: string, kind: MediaKind | "sticker", mediaId: string, caption?: string, filename?: string) => {
    const media: Record<string, unknown> = { id: mediaId };
    if (caption && kind !== "audio" && kind !== "sticker") media.caption = caption.slice(0, 1024);
    if (kind === "document" && filename) media.filename = filename;
    return { to, type: kind, [kind]: media };
};

/** Which Meta media type a MIME maps to (what a dashboard attachment becomes). */
export const mediaKindOfMime = (mime: string): MediaKind | "sticker" => {
    const m = mime.toLowerCase();
    if (m === "image/webp") return "sticker";
    if (m.startsWith("image/")) return "image";
    if (m.startsWith("video/")) return "video";
    if (m.startsWith("audio/")) return "audio";
    return "document";
};

export const mediaPayload = (to: string, url: string, caption?: string) => {
    const kind = mediaKindOf(url);
    const media: Record<string, unknown> = { link: url };
    if (caption && kind !== "audio") media.caption = caption.slice(0, 1024);
    if (kind === "document") media.filename = decodeURIComponent(new URL(url, "https://x").pathname.split("/").pop() || "file");
    return { to, type: kind, [kind]: media };
};

export const BUTTON_MAX = 3;
export const LIST_MAX = 10;
const BUTTON_TITLE_MAX = 20;
const ROW_TITLE_MAX = 24;
const ROW_DESC_MAX = 72;

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`);

/**
 * Interactive menu for up to LIST_MAX options: reply buttons for ≤ 3 labels,
 * otherwise a list. Row ids are the option index ("0", "1", …) so a reply can be
 * mapped back to the full label even when the title had to be shortened.
 * Returns null when there are too many options (caller falls back to a text menu).
 */
export const menuPayload = (to: string, title: string, labels: string[], listButton = "Choose"): Record<string, unknown> | null => {
    if (!labels.length || labels.length > LIST_MAX) return null;
    const body = { text: title.slice(0, 1024) || "Choose an option" };
    if (labels.length <= BUTTON_MAX) {
        return {
            to,
            type: "interactive",
            interactive: {
                type: "button",
                body,
                action: {
                    buttons: labels.map((l, i) => ({ type: "reply", reply: { id: String(i), title: clip(l, BUTTON_TITLE_MAX) || `Option ${i + 1}` } })),
                },
            },
        };
    }
    return {
        to,
        type: "interactive",
        interactive: {
            type: "list",
            body,
            action: {
                button: clip(listButton, BUTTON_TITLE_MAX),
                sections: [{
                    rows: labels.map((l, i) => ({
                        id: String(i),
                        title: clip(l, ROW_TITLE_MAX) || `Option ${i + 1}`,
                        ...(l.length > ROW_TITLE_MAX ? { description: clip(l, ROW_DESC_MAX) } : {}),
                    })),
                }],
            },
        },
    };
};

const NUMBER_EMOJI = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟", "1️⃣1️⃣", "1️⃣2️⃣"];

/** Plain-text fallback when a menu has more options than an interactive list allows. */
export const numberedMenuText = (title: string, labels: string[]) =>
    `${title}\n\n${labels.map((l, i) => `${NUMBER_EMOJI[i] ?? `${i + 1}.`} ${l}`).join("\n")}\n\n_Reply with a number_`;
