// Mirror of apps/worker/src/automations/re-engagement/config.ts.

export type ReEngagementConfig = {
    inactive_after_days: number
    cooldown_days: number
    message: string
    excluded_numbers: string[]
}

export const DEFAULT_RE_ENGAGEMENT_CONFIG: ReEngagementConfig = {
    inactive_after_days: 14,
    cooldown_days: 90,
    message: "Hey! We haven't heard from you in a while — just checking in. Is there anything we can help with? 🙂",
    excluded_numbers: [],
}

export function withReEngagementDefaults(raw: unknown): ReEngagementConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ReEngagementConfig>
    return {
        ...DEFAULT_RE_ENGAGEMENT_CONFIG,
        ...r,
        excluded_numbers: Array.isArray(r.excluded_numbers) ? r.excluded_numbers : [],
    }
}
