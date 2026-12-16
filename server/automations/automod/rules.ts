// Pure automod rule checks — no WhatsApp or DB access.

import { cleanDomain, type AutomodAction, type AutomodConfig, type MediaKind, type RuleKey } from "./config";

/** What automod needs to know about one group message. */
export interface AutomodMessage {
    text: string;
    /** whatsapp-web.js message type: chat, image, sticker, ptt, … */
    type: string;
    forwarded: boolean;
    /** WhatsApp shows "Forwarded many times" from 5 */
    forwarding_score: number;
    mentions: number;
}

/** One member's recent messages in one group (kept in memory for flood / duplicate checks). */
export interface Activity {
    at: number[];
    texts: Array<{ t: string; at: number }>;
}

export interface Violation {
    rule: RuleKey;
    action: AutomodAction;
    /** shown to the member in the warning */
    reason: string;
    /** for the admin alert and the log */
    detail: string;
}

// ─── Links ────────────────────────────────────────────────────────────────────

const TLDS = "com|net|org|in|io|co|me|ly|gl|gg|xyz|info|biz|app|dev|link|site|online|store|shop|live|tv|us|uk|ai|to|be|ru|cc|tk|club|top|pro|page|ws|su|id|pk|bd|lk|np|ae|news|fun|click|vip|win|bio|tech|cloud|digital";
const URL_RE = new RegExp(
    `(?:[a-z][a-z0-9+.-]*:\\/\\/[^\\s<>]+|www\\.[^\\s<>]+|(?<![@\\w.-])(?:[a-z0-9-]+\\.)+(?:${TLDS})(?![a-z0-9-])(?:[/?#][^\\s<>]*)?)`,
    "giu",
);
// "shop[dot]com", "shop(dot)com", "shop dot com", "shop . com" → "shop.com"
const HIDDEN_DOT = new RegExp(`([a-z0-9-])(?:\\s*[\\[({]\\s*dot\\s*[\\])}]\\s*|\\s+dot\\s+|\\s+\\.\\s+)(?=(?:${TLDS})(?![a-z0-9-]))`, "giu");

const INVITE_RE = /(?:chat\.whatsapp\.com|whatsapp\.com\/channel|t\.me|telegram\.(?:me|dog)|discord\.gg|discord(?:app)?\.com\/invite)\//i;

/** Every link in the text, including hidden ones like "shop[dot]com". */
export const findLinks = (text: string): string[] => {
    const t = text.replace(HIDDEN_DOT, "$1.");
    return Array.from(new Set((t.match(URL_RE) ?? []).map((l) => l.replace(/[).,!?'"]+$/, ""))));
};

const allowed = (link: string, allow: string[]) => {
    const host = cleanDomain(link);
    return allow.some((d) => host === d || host.endsWith(`.${d}`));
};

/** Links that break the rule (allow-list already applied). */
export const blockedLinks = (text: string, mode: "all" | "invites", allow: string[]): string[] =>
    findLinks(text).filter((l) => (mode === "all" || INVITE_RE.test(l)) && !allowed(l, allow));

// ─── Message shape ────────────────────────────────────────────────────────────

export const mediaKindOf = (type: string): MediaKind | null => {
    switch (type) {
        case "sticker": return "sticker";
        case "image": return "image";
        case "video": return "video";
        case "audio":
        case "ptt": return "audio";
        case "document": return "document";
        case "vcard":
        case "multi_vcard": return "contact";
        case "location": return "location";
        case "poll_creation": return "poll";
        default: return null;
    }
};

export const MEDIA_LABELS: Record<MediaKind, string> = {
    sticker: "Stickers", image: "Images", video: "Videos", audio: "Voice notes & audio",
    document: "Documents", contact: "Contact cards", location: "Locations", poll: "Polls",
};

/** Share of capital letters, or null when there are too few letters to judge. */
export const capsPercent = (text: string): number | null => {
    const letters = text.match(/[\p{Lu}\p{Ll}]/gu) ?? [];
    if (letters.length < 10) return null;
    const upper = letters.filter((c) => c !== c.toLowerCase()).length;
    return Math.round((upper / letters.length) * 100);
};

export const countEmoji = (text: string) => (text.match(/\p{Extended_Pictographic}/gu) ?? []).length;

export const countMentionsInText = (text: string) => (text.match(/@\d{6,}/g) ?? []).length;

// ─── Activity (flood / duplicate) ─────────────────────────────────────────────

const MAX_ENTRIES = 200;

const dupText = (text: string) => text.toLowerCase().replace(/\s+/g, " ").trim();

/** Adds this message and drops entries older than `keepMs`. */
export const pushActivity = (prev: Activity | undefined, text: string, now: number, keepMs: number): Activity => {
    const cutoff = now - keepMs;
    const t = dupText(text);
    return {
        at: [...(prev?.at ?? []).filter((x) => x >= cutoff), now].slice(-MAX_ENTRIES),
        texts: [...(prev?.texts ?? []).filter((x) => x.at >= cutoff), ...(t ? [{ t, at: now }] : [])].slice(-MAX_ENTRIES),
    };
};

/** How long activity must be kept for the configured flood / duplicate windows. */
export const activityWindowMs = (cfg: AutomodConfig) =>
    Math.max(cfg.rules.flood.seconds * 1000, cfg.rules.duplicate.minutes * 60_000);

// ─── The check ────────────────────────────────────────────────────────────────

/**
 * First rule the message breaks, or null. `activity` must already include this message.
 * Order: what the message *is* first (links, forwards, media…), then behaviour (repeats, flooding).
 */
export const findViolation = (cfg: AutomodConfig, msg: AutomodMessage, activity: Activity, now: number): Violation | null => {
    const r = cfg.rules;
    const hit = (rule: RuleKey, reason: string, detail: string): Violation => ({ rule, action: r[rule].action, reason, detail });

    if (r.links.enabled) {
        const links = blockedLinks(msg.text, r.links.mode, r.links.allow);
        if (links.length) {
            return hit("links",
                r.links.mode === "invites" ? "group invite links are not allowed here." : "links are not allowed in this group.",
                `link: ${links.slice(0, 3).join(", ")}`);
        }
    }
    if (r.forwarded.enabled && msg.forwarded && (!r.forwarded.only_frequent || msg.forwarding_score >= 5)) {
        return hit("forwarded", "forwarded messages are not allowed here.", r.forwarded.only_frequent ? "forwarded many times" : "forwarded message");
    }
    const kind = mediaKindOf(msg.type);
    if (r.media.enabled && kind && r.media.types.includes(kind)) {
        return hit("media", `${MEDIA_LABELS[kind].toLowerCase()} are not allowed here.`, `media: ${kind}`);
    }
    if (r.mentions.enabled && msg.mentions > r.mentions.max) {
        return hit("mentions", "please don't tag so many people at once.", `${msg.mentions} mentions (max ${r.mentions.max})`);
    }
    if (r.long_message.enabled && msg.text.length > r.long_message.max_chars) {
        return hit("long_message", "your message is too long.", `${msg.text.length} characters (max ${r.long_message.max_chars})`);
    }
    if (r.caps.enabled) {
        const pct = capsPercent(msg.text);
        if (pct !== null && pct >= r.caps.percent) return hit("caps", "please don't type in ALL CAPS.", `${pct}% capitals`);
    }
    if (r.emoji.enabled) {
        const n = countEmoji(msg.text);
        if (n > r.emoji.max) return hit("emoji", "too many emojis.", `${n} emojis (max ${r.emoji.max})`);
    }
    if (r.duplicate.enabled) {
        const t = dupText(msg.text);
        // very short texts ("ok", "👍") repeat naturally
        if (t.length >= 5) {
            const since = now - r.duplicate.minutes * 60_000;
            const n = activity.texts.filter((x) => x.t === t && x.at >= since).length;
            if (n > r.duplicate.limit) {
                return hit("duplicate", "please don't send the same message again and again.", `same message ${n}× in ${r.duplicate.minutes} min`);
            }
        }
    }
    if (r.flood.enabled) {
        const since = now - r.flood.seconds * 1000;
        const n = activity.at.filter((x) => x >= since).length;
        if (n > r.flood.max_messages) {
            return hit("flood", "you're sending messages too fast — please slow down.", `${n} messages in ${r.flood.seconds}s`);
        }
    }
    return null;
};

/** Whitelisted by phone number ("+91 98765 43210" or "98765 43210" matches 919876543210@c.us). */
export const isWhitelisted = (whitelist: string[], senderId: string) => {
    const phone = (senderId.split("@")[0] ?? "").replace(/\D/g, "");
    return !!phone && whitelist.some((w) => w.length >= 8 && phone.endsWith(w));
};
