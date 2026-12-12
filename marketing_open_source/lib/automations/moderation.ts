// Mirror of apps/worker/src/automations/moderation/config.ts + worker responses.

export type ModerationAction = "delete" | "delete_and_warn" | "warn"
export type AiCategory = "hate" | "violence" | "threats" | "harassment" | "sexual" | "self_harm"

export const AI_CATEGORIES: Array<{ v: AiCategory; label: string; hint: string }> = [
    { v: "hate", label: "Hate speech", hint: "Slurs or attacks on religion, caste, race, gender…" },
    { v: "violence", label: "Violence", hint: "Glorifying or encouraging violence" },
    { v: "threats", label: "Threats", hint: "Threatening to hurt or kill someone" },
    { v: "harassment", label: "Harassment", hint: "Targeted insults and bullying" },
    { v: "sexual", label: "Sexual content", hint: "Explicit or sexual messages" },
    { v: "self_harm", label: "Self-harm", hint: "Encouraging self-harm or suicide" },
]

export type ModerationConfig = {
    groups: Array<{ id: string; name: string }>
    words: string[]
    match: "word" | "contains"
    smart_match: boolean
    action: ModerationAction
    warning: string
    exempt_admins: boolean
    strikes: { enabled: boolean; limit: number; window_hours: number; remove_member: boolean; final_warning: string }
    notify_admin: { enabled: boolean; number: string }
    ai: { enabled: boolean; categories: AiCategory[] }
}

export const MAX_WORDS = 1000

export const DEFAULT_MODERATION_CONFIG: ModerationConfig = {
    groups: [],
    words: [],
    match: "word",
    smart_match: true,
    action: "delete_and_warn",
    warning: "⚠️ {{mention}} your message was removed because it breaks the group rules.",
    exempt_admins: true,
    strikes: { enabled: false, limit: 3, window_hours: 24, remove_member: false, final_warning: "🚫 {{mention}} was removed after {{limit}} rule violations." },
    notify_admin: { enabled: false, number: "" },
    ai: { enabled: false, categories: ["hate", "violence", "threats"] },
}

export function withModerationDefaults(raw: unknown): ModerationConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ModerationConfig>
    const d = DEFAULT_MODERATION_CONFIG
    return {
        ...d,
        ...r,
        strikes: { ...d.strikes, ...(r.strikes ?? {}) },
        notify_admin: { ...d.notify_admin, ...(r.notify_admin ?? {}) },
        ai: { ...d.ai, ...(r.ai ?? {}) },
    }
}

export type ModerationTestResult = {
    flagged: boolean
    words: string[]
    ai: { flagged: boolean; category: AiCategory | null; reason: string } | null
    ai_status: "off" | "skipped" | "checked" | "unavailable"
    action: ModerationAction | null
}

export type ModerationStatus = {
    groups: Array<{ id: string; name: string; bot_is_admin: boolean | null }>
    ai_available: boolean
    whatsapp_ready: boolean
}
