// Config contract for the "Feedback requests" card (automations.key = 'feedback_requests').
// Entirely ticker-driven: no keyword trigger, it watches Support tickets for resolved/closed
// tickets and asks for a rating automatically.

export interface FeedbackRequestsConfig {
    /** send once a ticket has been resolved/closed for this long */
    after_hours: number;
    question_message: string;
    thank_you_message: string;
    excluded_numbers: string[];
}

export const DEFAULT_FEEDBACK_REQUESTS_CONFIG: FeedbackRequestsConfig = {
    after_hours: 1,
    question_message: "Quick one — on a scale of 1 to 5, how satisfied were you with how we handled ticket {{ref}}? Just reply with a number (and anything else you'd like to add).",
    thank_you_message: "Thanks for letting us know! 🙏",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const str = (v: unknown, fallback: string): string => (typeof v === "string" && v.trim() ? v : fallback);

export function normalizeFeedbackRequestsConfig(raw: unknown): FeedbackRequestsConfig {
    const r = obj(raw);
    const d = DEFAULT_FEEDBACK_REQUESTS_CONFIG;
    return {
        // 0 = ask as soon as the ticket is resolved (the editor allows 0)
        after_hours: r.after_hours !== null && r.after_hours !== "" && Number.isFinite(Number(r.after_hours)) && Number(r.after_hours) >= 0 ? Number(r.after_hours) : d.after_hours,
        question_message: str(r.question_message, d.question_message),
        thank_you_message: str(r.thank_you_message, d.thank_you_message),
        excluded_numbers: strList(r.excluded_numbers),
    };
}
