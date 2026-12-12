// Config contract for the "Automod in groups" card (automations.key = 'automod').
// apps/web mirrors this in apps/web/lib/automations/automod.ts.

export type AutomodAction = "delete" | "delete_and_warn" | "warn";
export type MediaKind = "sticker" | "image" | "video" | "audio" | "document" | "contact" | "location" | "poll";
export type RuleKey = "links" | "forwarded" | "media" | "mentions" | "long_message" | "caps" | "emoji" | "duplicate" | "flood";

export const MEDIA_KINDS: MediaKind[] = ["sticker", "image", "video", "audio", "document", "contact", "location", "poll"];

interface Rule {
    enabled: boolean;
    action: AutomodAction;
}

export interface AutomodConfig {
    /** empty = every group this number is in */
    groups: Array<{ id: string; name: string }>;
    exempt_admins: boolean;
    /** phone numbers that are never moderated */
    whitelist: string[];
    /** {{mention}} = member, {{reason}} = which rule was broken */
    warning: string;
    rules: {
        /** "all" = any link; "invites" = only WhatsApp / Telegram / Discord group invites */
        links: Rule & { mode: "all" | "invites"; allow: string[] };
        /** only_frequent = just "Forwarded many times" */
        forwarded: Rule & { only_frequent: boolean };
        media: Rule & { types: MediaKind[] };
        mentions: Rule & { max: number };
        long_message: Rule & { max_chars: number };
        caps: Rule & { percent: number };
        emoji: Rule & { max: number };
        /** same text sent more than `limit` times within `minutes` */
        duplicate: Rule & { limit: number; minutes: number };
        /** more than `max_messages` within `seconds` */
        flood: Rule & { max_messages: number; seconds: number };
    };
    strikes: { enabled: boolean; limit: number; window_hours: number; remove_member: boolean; final_warning: string };
    notify_admin: { enabled: boolean; number: string };
}

export const MAX_LIST = 200;

export const DEFAULT_AUTOMOD_CONFIG: AutomodConfig = {
    groups: [],
    exempt_admins: true,
    whitelist: [],
    warning: "⚠️ {{mention}} {{reason}}",
    rules: {
        links: { enabled: true, action: "delete_and_warn", mode: "all", allow: [] },
        forwarded: { enabled: false, action: "delete", only_frequent: true },
        media: { enabled: false, action: "delete", types: [] },
        mentions: { enabled: false, action: "delete_and_warn", max: 5 },
        long_message: { enabled: false, action: "delete_and_warn", max_chars: 1500 },
        caps: { enabled: false, action: "warn", percent: 70 },
        emoji: { enabled: false, action: "delete", max: 15 },
        duplicate: { enabled: true, action: "delete", limit: 2, minutes: 10 },
        flood: { enabled: true, action: "delete_and_warn", max_messages: 5, seconds: 10 },
    },
    strikes: {
        enabled: false,
        limit: 3,
        window_hours: 24,
        remove_member: false,
        final_warning: "🚫 {{mention}} was removed after {{limit}} rule violations.",
    },
    notify_admin: { enabled: false, number: "" },
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
const list = (v: unknown, d: string[]) =>
    Array.isArray(v) ? Array.from(new Set(v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean))).slice(0, MAX_LIST) : d;
const action = (v: unknown, d: AutomodAction): AutomodAction =>
    (["delete", "delete_and_warn", "warn"] as const).includes(v as AutomodAction) ? (v as AutomodAction) : d;

/** lowercase, no scheme / www / path — "https://www.Shop.com/x" → "shop.com" */
export const cleanDomain = (s: string) => s.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");

export const normalizeAutomodConfig = (raw: unknown): AutomodConfig => {
    const r = obj(raw);
    const d = DEFAULT_AUTOMOD_CONFIG;
    const rr = obj(r.rules);
    const rule = <K extends RuleKey>(k: K) => {
        const x = obj(rr[k]);
        return { x, enabled: bool(x.enabled, d.rules[k].enabled), action: action(x.action, d.rules[k].action) };
    };
    const links = rule("links");
    const forwarded = rule("forwarded");
    const media = rule("media");
    const mentions = rule("mentions");
    const long = rule("long_message");
    const caps = rule("caps");
    const emoji = rule("emoji");
    const dup = rule("duplicate");
    const flood = rule("flood");
    const s = obj(r.strikes);
    const n = obj(r.notify_admin);
    return {
        groups: Array.isArray(r.groups)
            ? r.groups.map(obj).filter((g) => str(g.id, "").endsWith("@g.us")).map((g) => ({ id: str(g.id, ""), name: str(g.name, "") }))
            : d.groups,
        exempt_admins: bool(r.exempt_admins, d.exempt_admins),
        whitelist: list(r.whitelist, d.whitelist).map((p) => p.replace(/\D/g, "")).filter((p) => p.length >= 8),
        warning: str(r.warning, d.warning),
        rules: {
            links: {
                enabled: links.enabled, action: links.action,
                mode: links.x.mode === "invites" ? "invites" : "all",
                allow: Array.from(new Set(list(links.x.allow, d.rules.links.allow).map(cleanDomain).filter(Boolean))),
            },
            forwarded: { enabled: forwarded.enabled, action: forwarded.action, only_frequent: bool(forwarded.x.only_frequent, d.rules.forwarded.only_frequent) },
            media: {
                enabled: media.enabled, action: media.action,
                types: Array.isArray(media.x.types) ? MEDIA_KINDS.filter((k) => (media.x.types as unknown[]).includes(k)) : d.rules.media.types,
            },
            mentions: { enabled: mentions.enabled, action: mentions.action, max: num(mentions.x.max, d.rules.mentions.max, 1, 256) },
            long_message: { enabled: long.enabled, action: long.action, max_chars: num(long.x.max_chars, d.rules.long_message.max_chars, 50, 65_000) },
            caps: { enabled: caps.enabled, action: caps.action, percent: num(caps.x.percent, d.rules.caps.percent, 30, 100) },
            emoji: { enabled: emoji.enabled, action: emoji.action, max: num(emoji.x.max, d.rules.emoji.max, 1, 500) },
            duplicate: {
                enabled: dup.enabled, action: dup.action,
                limit: num(dup.x.limit, d.rules.duplicate.limit, 1, 20),
                minutes: num(dup.x.minutes, d.rules.duplicate.minutes, 1, 24 * 60),
            },
            flood: {
                enabled: flood.enabled, action: flood.action,
                max_messages: num(flood.x.max_messages, d.rules.flood.max_messages, 2, 100),
                seconds: num(flood.x.seconds, d.rules.flood.seconds, 3, 600),
            },
        },
        strikes: {
            enabled: bool(s.enabled, d.strikes.enabled),
            limit: num(s.limit, d.strikes.limit, 1, 50),
            window_hours: num(s.window_hours, d.strikes.window_hours, 1, 24 * 90),
            remove_member: bool(s.remove_member, d.strikes.remove_member),
            final_warning: str(s.final_warning, d.strikes.final_warning),
        },
        notify_admin: { enabled: bool(n.enabled, d.notify_admin.enabled), number: str(n.number, "").trim() },
    };
};

export const anyRuleOn = (cfg: AutomodConfig) =>
    (Object.keys(cfg.rules) as RuleKey[]).some((k) => cfg.rules[k].enabled && (k !== "media" || cfg.rules.media.types.length > 0));
