// Config contract for the "Business hours" card (automations.key = 'business_hours').
// Unlike lead capture / conversation tags, this one is active: outside the configured
// hours it sends the away message and tells the processor to stop (no AI/FAQ/commands).

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat";
export const WEEKDAYS: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export interface DayHours {
    enabled: boolean;
    /** "HH:MM", 24h, in `timezone` */
    open: string;
    close: string;
}

export interface BusinessHoursConfig {
    timezone: string;
    hours: Record<Weekday, DayHours>;
    away_message: string;
    /** don't resend the away message to the same chat within this many hours */
    cooldown_hours: number;
    excluded_numbers: string[];
}

const DEFAULT_DAY: DayHours = { enabled: true, open: "09:00", close: "18:00" };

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
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const day = (v: unknown, fallback: DayHours): DayHours => {
    const r = obj(v);
    return {
        enabled: typeof r.enabled === "boolean" ? r.enabled : fallback.enabled,
        open: typeof r.open === "string" ? r.open : fallback.open,
        close: typeof r.close === "string" ? r.close : fallback.close,
    };
};

export function normalizeBusinessHoursConfig(raw: unknown): BusinessHoursConfig {
    const r = obj(raw);
    const hoursRaw = obj(r.hours);
    const hours = Object.fromEntries(WEEKDAYS.map((w) => [w, day(hoursRaw[w], DEFAULT_BUSINESS_HOURS_CONFIG.hours[w])])) as Record<Weekday, DayHours>;
    return {
        timezone: typeof r.timezone === "string" && r.timezone ? r.timezone : DEFAULT_BUSINESS_HOURS_CONFIG.timezone,
        hours,
        away_message: typeof r.away_message === "string" && r.away_message ? r.away_message : DEFAULT_BUSINESS_HOURS_CONFIG.away_message,
        cooldown_hours: Number.isFinite(Number(r.cooldown_hours)) ? Math.max(0, Number(r.cooldown_hours)) : DEFAULT_BUSINESS_HOURS_CONFIG.cooldown_hours,
        excluded_numbers: strList(r.excluded_numbers),
    };
}
