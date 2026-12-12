// Mirror of apps/worker/src/automations/lead-capture/config.ts.

export type LeadFollowupConfig = {
    enabled: boolean
    after_hours: number
    message: string
}

export type LeadCaptureConfig = {
    trigger: "always" | "keywords"
    trigger_keywords: string[]
    business_context: string
    excluded_numbers: string[]
    followup: LeadFollowupConfig
}

export const DEFAULT_LEAD_CAPTURE_CONFIG: LeadCaptureConfig = {
    trigger: "always",
    trigger_keywords: ["price", "quote", "interested", "demo"],
    business_context: "",
    excluded_numbers: [],
    followup: {
        enabled: false,
        after_hours: 24,
        message: "Hey {{name}}! Just checking in — still interested in {{need}}? Happy to answer any questions. 🙂",
    },
}

export function withLeadCaptureDefaults(raw: unknown): LeadCaptureConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<LeadCaptureConfig>
    return { ...DEFAULT_LEAD_CAPTURE_CONFIG, ...r, followup: { ...DEFAULT_LEAD_CAPTURE_CONFIG.followup, ...(r.followup ?? {}) } }
}

export type WaLead = {
    id: string
    chat_id: string
    contact_name: string | null
    name: string | null
    email: string | null
    company: string | null
    need: string | null
    status: "new" | "qualified" | "contacted" | "won" | "lost"
    last_excerpt: string | null
    followup_sent_at: string | null
    created_at: string
    updated_at: string
}
