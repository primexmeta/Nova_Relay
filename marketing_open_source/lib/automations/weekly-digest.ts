// Mirror of apps/worker/src/automations/weekly-digest/config.ts.

import type { Schedule } from "./scheduled-actions"

export type WeeklyDigestSections = {
    leads: boolean
    bookings: boolean
    tickets: boolean
    sentiment: boolean
}

export type WeeklyDigestConfig = {
    recipient: string
    timezone: string
    schedule: Schedule
    sections: WeeklyDigestSections
}

export const DEFAULT_WEEKLY_DIGEST_CONFIG: WeeklyDigestConfig = {
    recipient: "",
    timezone: "Asia/Kolkata",
    schedule: { repeat: "weekly", time: "09:00", date: "", days: ["mon"], day_of_month: 1 },
    sections: { leads: true, bookings: true, tickets: true, sentiment: true },
}

export function withWeeklyDigestDefaults(raw: unknown): WeeklyDigestConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<WeeklyDigestConfig>
    return {
        ...DEFAULT_WEEKLY_DIGEST_CONFIG,
        ...r,
        schedule: { ...DEFAULT_WEEKLY_DIGEST_CONFIG.schedule, ...(r.schedule ?? {}) },
        sections: { ...DEFAULT_WEEKLY_DIGEST_CONFIG.sections, ...(r.sections ?? {}) },
    }
}
