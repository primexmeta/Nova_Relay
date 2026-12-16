// Config contract for the "Booking requests" card (automations.key = 'booking_requests').
// Collects appointment/demo intent into a list the business reads and confirms manually --
// there's no calendar integration, so dates/times are stored as free text.

export interface BookingRequestsConfig {
    trigger: "always" | "keywords";
    trigger_keywords: string[];
    ask_date_message: string;
    ask_time_message: string;
    confirmation_message: string;
    business_context: string;
    excluded_numbers: string[];
}

export const DEFAULT_BOOKING_REQUESTS_CONFIG: BookingRequestsConfig = {
    trigger: "keywords",
    trigger_keywords: ["book", "appointment", "schedule", "demo", "meeting", "visit", "slot"],
    ask_date_message: "Sure! What date works for you?",
    ask_time_message: "Got it. What time would you prefer?",
    confirmation_message: "You're booked in for {{date}} at {{time}}, {{name}}! We'll confirm shortly. 🙌",
    business_context: "",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() ? v : fallback);

export function normalizeBookingRequestsConfig(raw: unknown): BookingRequestsConfig {
    const r = obj(raw);
    const d = DEFAULT_BOOKING_REQUESTS_CONFIG;
    return {
        trigger: r.trigger === "always" ? "always" : "keywords",
        trigger_keywords: strList(r.trigger_keywords, d.trigger_keywords),
        ask_date_message: str(r.ask_date_message, d.ask_date_message),
        ask_time_message: str(r.ask_time_message, d.ask_time_message),
        confirmation_message: str(r.confirmation_message, d.confirmation_message),
        business_context: typeof r.business_context === "string" ? r.business_context : "",
        excluded_numbers: strList(r.excluded_numbers, []),
    };
}
