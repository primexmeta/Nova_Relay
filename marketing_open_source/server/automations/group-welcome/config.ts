// Config contract for the "Group welcome" card (automations.key = 'group_welcome').
// Web-channel only (group membership isn't a Meta Cloud API concept) -- welcomes the
// person who joined, distinct from Invite Tracker which thanks whoever added them.

export interface GroupWelcomeConfig {
    /** which groups to welcome in; empty = every group this number is in */
    groups: Array<{ id: string; name: string }>;
    welcome_message: string;
    /** numbers that join but shouldn't be welcomed, e.g. staff/bot accounts */
    excluded_numbers: string[];
}

export const DEFAULT_GROUP_WELCOME_CONFIG: GroupWelcomeConfig = {
    groups: [],
    welcome_message: "Welcome to {{group}}, {{member}}! 👋 Glad to have you here — feel free to introduce yourself.",
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

export function normalizeGroupWelcomeConfig(raw: unknown): GroupWelcomeConfig {
    const r = obj(raw);
    const d = DEFAULT_GROUP_WELCOME_CONFIG;
    return {
        groups: Array.isArray(r.groups) ? r.groups.filter((g): g is { id: string; name: string } => !!g && typeof g === "object" && typeof (g as any).id === "string") : [],
        welcome_message: typeof r.welcome_message === "string" && r.welcome_message.trim() ? r.welcome_message : d.welcome_message,
        excluded_numbers: strList(r.excluded_numbers),
    };
}
