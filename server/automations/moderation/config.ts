// Config contract for the "AI-Powered Hate Speech & Violence Prevention" card
// (automations.key = 'hate_speech_prevention'). apps/web mirrors this in
// apps/web/lib/automations/moderation.ts.

export type ModerationAction = "delete" | "delete_and_warn" | "warn";
export type AiCategory = "hate" | "violence" | "threats" | "harassment" | "sexual" | "self_harm";

export const AI_CATEGORIES: AiCategory[] = ["hate", "violence", "threats", "harassment", "sexual", "self_harm"];

export interface ModerationConfig {
    /** empty = every group this number is in */
    groups: Array<{ id: string; name: string }>;
    /** blocked words / phrases */
    words: string[];
    /** "word" = whole words only; "contains" = also inside other words */
    match: "word" | "contains";
    /** catch tricks like b@d, b.a.d, baaad */
    smart_match: boolean;
    action: ModerationAction;
    warning: string;
    exempt_admins: boolean;
    strikes: { enabled: boolean; limit: number; window_hours: number; remove_member: boolean; final_warning: string };
    notify_admin: { enabled: boolean; number: string };
    ai: { enabled: boolean; categories: AiCategory[] };
}

export const MAX_WORDS = 1000;

export const DEFAULT_MODERATION_CONFIG: ModerationConfig = {
    groups: [],
    words: [],
    match: "word",
    smart_match: true,
    action: "delete_and_warn",
    warning: "⚠️ {{mention}} your message was removed because it breaks the group rules.",
    exempt_admins: true,
    strikes: {
        enabled: false,
        limit: 3,
        window_hours: 24,
        remove_member: false,
        final_warning: "🚫 {{mention}} was removed after {{limit}} rule violations.",
    },
    notify_admin: { enabled: false, number: "" },
    ai: { enabled: false, categories: ["hate", "violence", "threats"] },
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;

export const normalizeModerationConfig = (raw: unknown): ModerationConfig => {
    const r = obj(raw);
    const d = DEFAULT_MODERATION_CONFIG;
    const s = obj(r.strikes);
    const n = obj(r.notify_admin);
    const ai = obj(r.ai);
    const words = Array.isArray(r.words)
        ? Array.from(new Set(r.words.filter((w): w is string => typeof w === "string").map((w) => w.trim().toLowerCase()).filter(Boolean))).slice(0, MAX_WORDS)
        : d.words;
    return {
        groups: Array.isArray(r.groups)
            ? r.groups.map(obj).filter((g) => str(g.id, "").endsWith("@g.us")).map((g) => ({ id: str(g.id, ""), name: str(g.name, "") }))
            : d.groups,
        words,
        match: r.match === "contains" ? "contains" : "word",
        smart_match: bool(r.smart_match, d.smart_match),
        action: (["delete", "delete_and_warn", "warn"] as const).includes(r.action as ModerationAction) ? (r.action as ModerationAction) : d.action,
        warning: str(r.warning, d.warning),
        exempt_admins: bool(r.exempt_admins, d.exempt_admins),
        strikes: {
            enabled: bool(s.enabled, d.strikes.enabled),
            limit: num(s.limit, d.strikes.limit, 1, 50),
            window_hours: num(s.window_hours, d.strikes.window_hours, 1, 24 * 90),
            remove_member: bool(s.remove_member, d.strikes.remove_member),
            final_warning: str(s.final_warning, d.strikes.final_warning),
        },
        notify_admin: { enabled: bool(n.enabled, d.notify_admin.enabled), number: str(n.number, "").trim() },
        ai: {
            enabled: bool(ai.enabled, d.ai.enabled),
            categories: Array.isArray(ai.categories)
                ? (ai.categories.filter((c) => AI_CATEGORIES.includes(c as AiCategory)) as AiCategory[])
                : d.ai.categories,
        },
    };
};
