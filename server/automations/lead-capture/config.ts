// Config contract for the "Lead capture" card (automations.key = 'lead_capture').
// Capture itself is passive; the one-shot follow-up nudge below is the only thing it ever sends.

export interface LeadCaptureConfig {
    /** "always" = every inbound DM; "keywords" = only chats whose first message matched one of these */
    trigger: "always" | "keywords";
    trigger_keywords: string[];
    /** extra instructions folded into the extraction prompt, e.g. "We sell industrial pumps" */
    business_context: string;
    excluded_numbers: string[];
    followup: {
        enabled: boolean;
        /** send once a lead has sat at status "new" with no update for this long */
        after_hours: number;
        message: string;
    };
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
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[]): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);

export function normalizeLeadCaptureConfig(raw: unknown): LeadCaptureConfig {
    const r = obj(raw);
    const f = obj(r.followup);
    return {
        trigger: r.trigger === "keywords" ? "keywords" : "always",
        trigger_keywords: strList(r.trigger_keywords, DEFAULT_LEAD_CAPTURE_CONFIG.trigger_keywords),
        business_context: typeof r.business_context === "string" ? r.business_context : "",
        excluded_numbers: strList(r.excluded_numbers, []),
        followup: {
            enabled: typeof f.enabled === "boolean" ? f.enabled : DEFAULT_LEAD_CAPTURE_CONFIG.followup.enabled,
            after_hours: Number.isFinite(Number(f.after_hours)) && Number(f.after_hours) > 0 ? Number(f.after_hours) : DEFAULT_LEAD_CAPTURE_CONFIG.followup.after_hours,
            message: typeof f.message === "string" && f.message.trim() ? f.message : DEFAULT_LEAD_CAPTURE_CONFIG.followup.message,
        },
    };
}
