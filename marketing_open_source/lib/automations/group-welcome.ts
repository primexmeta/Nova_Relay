// Mirror of apps/worker/src/automations/group-welcome/config.ts.

export type GroupWelcomeConfig = {
    groups: Array<{ id: string; name: string }>
    welcome_message: string
    excluded_numbers: string[]
}

export const DEFAULT_GROUP_WELCOME_CONFIG: GroupWelcomeConfig = {
    groups: [],
    welcome_message: "Welcome to {{group}}, {{member}}! 👋 Glad to have you here — feel free to introduce yourself.",
    excluded_numbers: [],
}

export function withGroupWelcomeDefaults(raw: unknown): GroupWelcomeConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<GroupWelcomeConfig>
    return { ...DEFAULT_GROUP_WELCOME_CONFIG, ...r }
}
