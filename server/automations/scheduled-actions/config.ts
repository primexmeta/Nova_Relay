// Config contract for the "Scheduled actions" card (automations.key = 'scheduled_actions').
// apps/web keeps a matching type in apps/web/lib/automations/scheduled-actions.ts.

import { isValidTimeZone } from "../lib/time";
import { normalizeSchedule, type Schedule } from "../lib/schedule";

export type { Repeat, Schedule } from "../lib/schedule";

export interface ScheduledItem {
    id: string;
    name: string;
    enabled: boolean;
    message: string;
    /** phone numbers in any format */
    numbers: string[];
    groups: Array<{ id: string; name: string }>;
    schedule: Schedule;
}

export interface ScheduledActionsConfig {
    timezone: string;
    /** pause between recipients, to stay clear of WhatsApp spam limits */
    gap_seconds: number;
    items: ScheduledItem[];
}

export const MAX_ITEMS = 50;
export const MAX_RECIPIENTS = 200;

export const DEFAULT_SCHEDULED_CONFIG: ScheduledActionsConfig = { timezone: "Asia/Kolkata", gap_seconds: 5, items: [] };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);

export const normalizeScheduledConfig = (raw: unknown): ScheduledActionsConfig => {
    const r = obj(raw);
    const items = Array.isArray(r.items) ? r.items : [];
    const seen = new Set<string>();
    return {
        timezone: isValidTimeZone(str(r.timezone)) ? str(r.timezone) : DEFAULT_SCHEDULED_CONFIG.timezone,
        gap_seconds: typeof r.gap_seconds === "number" ? Math.min(120, Math.max(1, r.gap_seconds)) : DEFAULT_SCHEDULED_CONFIG.gap_seconds,
        items: items.slice(0, MAX_ITEMS).map((raw, i) => {
            const it = obj(raw);
            let id = str(it.id).trim() || `item${i + 1}`;
            while (seen.has(id)) id += "_";
            seen.add(id);
            const groups = Array.isArray(it.groups)
                ? it.groups.map(obj).filter((g) => str(g.id).endsWith("@g.us")).map((g) => ({ id: str(g.id), name: str(g.name) }))
                : [];
            return {
                id,
                name: str(it.name).trim() || `Scheduled message ${i + 1}`,
                enabled: typeof it.enabled === "boolean" ? it.enabled : true,
                message: str(it.message),
                numbers: Array.isArray(it.numbers) ? it.numbers.filter((n): n is string => typeof n === "string" && !!n.trim()) : [],
                groups,
                schedule: normalizeSchedule(it.schedule),
            };
        }),
    };
};
