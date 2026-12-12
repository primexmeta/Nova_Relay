// Mirror of apps/worker/src/automations/business-hours/config.ts.

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat"
export const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]

export type DayHours = { enabled: boolean; open: string; close: string }

export type BusinessHoursConfig = {
    timezone: string
    hours: Record<Weekday, DayHours>
    away_message: string
    cooldown_hours: number
    excluded_numbers: string[]
}

const DEFAULT_DAY: DayHours = { enabled: true, open: "09:00", close: "18:00" }

export const DEFAULT_BUSINESS_HOURS_CONFIG: BusinessHoursConfig = {
    timezone: "Asia/Kolkata",
    hours: {
        sun: { ...DEFAULT_DAY, enabled: false },
        mon: DEFAULT_DAY, tue: DEFAULT_DAY, wed: DEFAULT_DAY, thu: DEFAULT_DAY, fri: DEFAULT_DAY,
        sat: { ...DEFAULT_DAY, enabled: false },
    },
    away_message: "Thanks for reaching out! We're outside business hours right now ({{hours}}) — we'll get back to you as soon as we're back. 🙏",
    cooldown_hours: 6,
    excluded_numbers: [],
}

export function withBusinessHoursDefaults(raw: unknown): BusinessHoursConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<BusinessHoursConfig>
    const hours = { ...DEFAULT_BUSINESS_HOURS_CONFIG.hours, ...(r.hours ?? {}) }
    return { ...DEFAULT_BUSINESS_HOURS_CONFIG, ...r, hours }
}
