// Mirror of apps/worker/src/automations/support-tickets/config.ts.

export type SupportTicketsConfig = {
    trigger: "always" | "keywords"
    trigger_keywords: string[]
    ask_details_message: string
    confirmation_message: string
    business_context: string
    excluded_numbers: string[]
}

export const DEFAULT_SUPPORT_TICKETS_CONFIG: SupportTicketsConfig = {
    trigger: "keywords",
    trigger_keywords: ["issue", "problem", "complaint", "broken", "not working", "refund", "wrong", "damaged"],
    ask_details_message: "Sorry to hear that! Could you tell me a bit more about what went wrong?",
    confirmation_message: "Thanks {{name}} — I've logged this as ticket {{ref}}. Our team will get back to you shortly. 🙏",
    business_context: "",
    excluded_numbers: [],
}

export function withSupportTicketsDefaults(raw: unknown): SupportTicketsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<SupportTicketsConfig>
    return { ...DEFAULT_SUPPORT_TICKETS_CONFIG, ...r }
}

export type WaSupportTicket = {
    id: string
    ref: string
    chat_id: string
    contact_name: string | null
    issue_summary: string | null
    order_reference: string | null
    status: "open" | "in_progress" | "resolved" | "closed"
    created_at: string
    updated_at: string
}
