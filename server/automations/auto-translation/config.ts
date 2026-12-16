// Config contract for the "Auto translation" card (automations.key = 'auto_translation').
// Passive, like Lead Capture / Conversation Tags: translates whatever comes in without
// gating or replacing any other automation's reply.

export interface AutoTranslationConfig {
    target_language: string;
    scope: "dms" | "groups" | "both";
    excluded_numbers: string[];
}

export const DEFAULT_AUTO_TRANSLATION_CONFIG: AutoTranslationConfig = {
    target_language: "English",
    scope: "both",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[] = []): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);

export function normalizeAutoTranslationConfig(raw: unknown): AutoTranslationConfig {
    const r = obj(raw);
    const d = DEFAULT_AUTO_TRANSLATION_CONFIG;
    return {
        target_language: typeof r.target_language === "string" && r.target_language.trim() ? r.target_language : d.target_language,
        scope: r.scope === "dms" || r.scope === "groups" ? r.scope : "both",
        excluded_numbers: strList(r.excluded_numbers),
    };
}
