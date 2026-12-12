// Mirror of apps/worker/src/automations/drip-campaigns/config.ts.

export type DripStep = {
    id: string
    delay_hours: number
    message: string
}

export type DripCampaignsConfig = {
    trigger: "always" | "keywords"
    trigger_keywords: string[]
    steps: DripStep[]
    excluded_numbers: string[]
}

const newStepId = () => Math.random().toString(36).slice(2, 10)

export function newDripStep(): DripStep {
    return { id: newStepId(), delay_hours: 24, message: "" }
}

export const DEFAULT_DRIP_CAMPAIGNS_CONFIG: DripCampaignsConfig = {
    trigger: "keywords",
    trigger_keywords: ["info", "pricing", "interested"],
    steps: [
        { id: newStepId(), delay_hours: 0, message: "Thanks for reaching out! Here's a bit more about what we offer. 👋" },
        { id: newStepId(), delay_hours: 24, message: "Just checking in — any questions so far? Happy to help. 🙂" },
        { id: newStepId(), delay_hours: 72, message: "Last note from us for now — let us know whenever you're ready. 🙌" },
    ],
    excluded_numbers: [],
}

export function withDripCampaignsDefaults(raw: unknown): DripCampaignsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<DripCampaignsConfig>
    return {
        ...DEFAULT_DRIP_CAMPAIGNS_CONFIG,
        ...r,
        steps: Array.isArray(r.steps) ? r.steps : DEFAULT_DRIP_CAMPAIGNS_CONFIG.steps,
        trigger_keywords: Array.isArray(r.trigger_keywords) ? r.trigger_keywords : DEFAULT_DRIP_CAMPAIGNS_CONFIG.trigger_keywords,
        excluded_numbers: Array.isArray(r.excluded_numbers) ? r.excluded_numbers : [],
    }
}

export type WaDripEnrollment = {
    id: string
    chat_id: string
    contact_name: string | null
    current_step: number
    next_send_at: string
    status: "active" | "completed" | "stopped"
    enrolled_at: string
    updated_at: string
}
