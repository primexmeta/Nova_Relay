// Mirror of apps/worker/src/automations/automod/config.ts + worker responses.

export type AutomodAction = "delete" | "delete_and_warn" | "warn"
export type MediaKind = "sticker" | "image" | "video" | "audio" | "document" | "contact" | "location" | "poll"
export type RuleKey = "links" | "forwarded" | "media" | "mentions" | "long_message" | "caps" | "emoji" | "duplicate" | "flood"

export const MEDIA_KINDS: Array<{ v: MediaKind; label: string }> = [
    { v: "sticker", label: "Stickers" },
    { v: "image", label: "Images" },
    { v: "video", label: "Videos" },
    { v: "audio", label: "Voice notes & audio" },
    { v: "document", label: "Documents" },
    { v: "contact", label: "Contact cards" },
    { v: "location", label: "Locations" },
    { v: "poll", label: "Polls" },
]

type Rule = { enabled: boolean; action: AutomodAction }

export type AutomodConfig = {
    groups: Array<{ id: string; name: string }>
    exempt_admins: boolean
    whitelist: string[]
    warning: string
    rules: {
        links: Rule & { mode: "all" | "invites"; allow: string[] }
        forwarded: Rule & { only_frequent: boolean }
        media: Rule & { types: MediaKind[] }
        mentions: Rule & { max: number }
        long_message: Rule & { max_chars: number }
        caps: Rule & { percent: number }
        emoji: Rule & { max: number }
        duplicate: Rule & { limit: number; minutes: number }
        flood: Rule & { max_messages: number; seconds: number }
    }
    strikes: { enabled: boolean; limit: number; window_hours: number; remove_member: boolean; final_warning: string }
    notify_admin: { enabled: boolean; number: string }
}

export const MAX_LIST = 200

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
    strikes: { enabled: false, limit: 3, window_hours: 24, remove_member: false, final_warning: "🚫 {{mention}} was removed after {{limit}} rule violations." },
    notify_admin: { enabled: false, number: "" },
}

export function withAutomodDefaults(raw: unknown): AutomodConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<AutomodConfig>
    const d = DEFAULT_AUTOMOD_CONFIG
    const rr = (r.rules ?? {}) as Partial<AutomodConfig["rules"]>
    const rules = Object.fromEntries(
        (Object.keys(d.rules) as RuleKey[]).map(k => [k, { ...d.rules[k], ...(rr[k] ?? {}) }])
    ) as AutomodConfig["rules"]
    return {
        ...d,
        ...r,
        rules,
        strikes: { ...d.strikes, ...(r.strikes ?? {}) },
        notify_admin: { ...d.notify_admin, ...(r.notify_admin ?? {}) },
    }
}

export type AutomodTestInput = { text: string; type: string; forwarded: boolean; frequent: boolean; times: number }

export type AutomodTestResult = {
    violation: { rule: RuleKey; action: AutomodAction; reason: string; detail: string } | null
    sent: number
}

export type AutomodStatus = {
    groups: Array<{ id: string; name: string; bot_is_admin: boolean | null }>
    whatsapp_ready: boolean
}
