// Config contract for the "Sentiment & intent tagging" card (automations.key = 'conversation_tags').
// Passive, like lead capture: it never replies.

export interface ConversationTagsConfig {
    business_context: string;
    excluded_numbers: string[];
}

export const DEFAULT_CONVERSATION_TAGS_CONFIG: ConversationTagsConfig = {
    business_context: "",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function normalizeConversationTagsConfig(raw: unknown): ConversationTagsConfig {
    const r = obj(raw);
    return {
        business_context: typeof r.business_context === "string" ? r.business_context : "",
        excluded_numbers: strList(r.excluded_numbers),
    };
}
