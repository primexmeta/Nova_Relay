// Mirror of apps/worker/src/automations/feedback-requests/config.ts.

export type FeedbackRequestsConfig = {
    after_hours: number
    question_message: string
    thank_you_message: string
    excluded_numbers: string[]
}

export const DEFAULT_FEEDBACK_REQUESTS_CONFIG: FeedbackRequestsConfig = {
    after_hours: 1,
    question_message: "Quick one — on a scale of 1 to 5, how satisfied were you with how we handled ticket {{ref}}? Just reply with a number (and anything else you'd like to add).",
    thank_you_message: "Thanks for letting us know! 🙏",
    excluded_numbers: [],
}

export function withFeedbackRequestsDefaults(raw: unknown): FeedbackRequestsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<FeedbackRequestsConfig>
    return { ...DEFAULT_FEEDBACK_REQUESTS_CONFIG, ...r }
}

export type WaFeedbackRequest = {
    id: string
    chat_id: string
    contact_name: string | null
    source_type: "ticket"
    source_id: string
    rating: number | null
    comment: string | null
    status: "pending" | "responded" | "skipped"
    created_at: string
    responded_at: string | null
}
