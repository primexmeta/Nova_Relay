// Config contract for the "Support tickets" card (automations.key = 'support_tickets').
// Collects complaints/issues into a ticket list the business works manually.

export interface SupportTicketsConfig {
    trigger: "always" | "keywords";
    trigger_keywords: string[];
    ask_details_message: string;
    confirmation_message: string;
    business_context: string;
    excluded_numbers: string[];
}

export const DEFAULT_SUPPORT_TICKETS_CONFIG: SupportTicketsConfig = {
    trigger: "keywords",
    trigger_keywords: ["issue", "problem", "complaint", "broken", "not working", "refund", "wrong", "damaged"],
    ask_details_message: "Sorry to hear that! Could you tell me a bit more about what went wrong?",
    confirmation_message: "Thanks {{name}} — I've logged this as ticket {{ref}}. Our team will get back to you shortly. 🙏",
    business_context: "",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);
const str = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() ? v : fallback);

export function normalizeSupportTicketsConfig(raw: unknown): SupportTicketsConfig {
    const r = obj(raw);
    const d = DEFAULT_SUPPORT_TICKETS_CONFIG;
    return {
        trigger: r.trigger === "always" ? "always" : "keywords",
        trigger_keywords: strList(r.trigger_keywords, d.trigger_keywords),
        ask_details_message: str(r.ask_details_message, d.ask_details_message),
        confirmation_message: str(r.confirmation_message, d.confirmation_message),
        business_context: typeof r.business_context === "string" ? r.business_context : "",
        excluded_numbers: strList(r.excluded_numbers, []),
    };
}
