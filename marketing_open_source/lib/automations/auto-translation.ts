// Mirror of apps/worker/src/automations/auto-translation/config.ts.

export type AutoTranslationScope = "dms" | "groups" | "both"

export type AutoTranslationConfig = {
    target_language: string
    scope: AutoTranslationScope
    excluded_numbers: string[]
}

export const DEFAULT_AUTO_TRANSLATION_CONFIG: AutoTranslationConfig = {
    target_language: "English",
    scope: "both",
    excluded_numbers: [],
}

export function withAutoTranslationDefaults(raw: unknown): AutoTranslationConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<AutoTranslationConfig>
    return {
        ...DEFAULT_AUTO_TRANSLATION_CONFIG,
        ...r,
        excluded_numbers: Array.isArray(r.excluded_numbers) ? r.excluded_numbers : [],
    }
}
