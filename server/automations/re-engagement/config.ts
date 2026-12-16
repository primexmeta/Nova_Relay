// Config contract for the "Re-engagement" card (automations.key = 're_engagement').
// A daily scan, not per-message: finds contacts who haven't sent a message in
// `inactive_after_days`, sends each one `message` once, then won't message that
// same contact again for `cooldown_days` even if they stay dormant.

export interface ReEngagementConfig {
    inactive_after_days: number;
    cooldown_days: number;
    message: string;
    excluded_numbers: string[];
}

export const DEFAULT_RE_ENGAGEMENT_CONFIG: ReEngagementConfig = {
    inactive_after_days: 14,
    cooldown_days: 90,
    message: "Hey! We haven't heard from you in a while — just checking in. Is there anything we can help with? 🙂",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[] = []): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);
const posInt = (v: unknown, fallback: number): number => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.round(Number(v)) : fallback);

export function normalizeReEngagementConfig(raw: unknown): ReEngagementConfig {
    const r = obj(raw);
    const d = DEFAULT_RE_ENGAGEMENT_CONFIG;
    return {
        inactive_after_days: posInt(r.inactive_after_days, d.inactive_after_days),
        cooldown_days: posInt(r.cooldown_days, d.cooldown_days),
        message: typeof r.message === "string" && r.message.trim() ? r.message : d.message,
        excluded_numbers: strList(r.excluded_numbers),
    };
}
