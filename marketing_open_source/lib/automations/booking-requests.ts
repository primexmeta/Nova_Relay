// Mirror of apps/worker/src/automations/booking-requests/config.ts.

export type BookingRequestsConfig = {
    trigger: "always" | "keywords"
    trigger_keywords: string[]
    ask_date_message: string
    ask_time_message: string
    confirmation_message: string
    business_context: string
    excluded_numbers: string[]
}

export const DEFAULT_BOOKING_REQUESTS_CONFIG: BookingRequestsConfig = {
    trigger: "keywords",
    trigger_keywords: ["book", "appointment", "schedule", "demo", "meeting", "visit", "slot"],
    ask_date_message: "Sure! What date works for you?",
    ask_time_message: "Got it. What time would you prefer?",
    confirmation_message: "You're booked in for {{date}} at {{time}}, {{name}}! We'll confirm shortly. 🙌",
    business_context: "",
    excluded_numbers: [],
}

export function withBookingRequestsDefaults(raw: unknown): BookingRequestsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BookingRequestsConfig>
    return { ...DEFAULT_BOOKING_REQUESTS_CONFIG, ...r }
}

export type WaBookingRequest = {
    id: string
    chat_id: string
    contact_name: string | null
    name: string | null
    preferred_date: string | null
    preferred_time: string | null
    reason: string | null
    status: "pending" | "confirmed" | "cancelled"
    created_at: string
    updated_at: string
}
