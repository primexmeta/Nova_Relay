// Shared schedule shape + maths ("once / daily / weekly / monthly at HH:MM")
// used by Scheduled actions, Quiz/Poll/Challenge and anything else time-based.

import { WEEKDAYS, addDays, parseClock, weekdayOf, zonedNow, zonedToUtc, CATCH_UP_MINUTES, type Weekday, type ZonedNow } from "./time";

export type Repeat = "once" | "daily" | "weekly" | "monthly";

export interface Schedule {
    repeat: Repeat;
    /** local time "HH:MM" in the config timezone */
    time: string;
    /** once: YYYY-MM-DD */
    date: string;
    /** weekly: which days */
    days: Weekday[];
    /** monthly: 1–31 (short months use their last day) */
    day_of_month: number;
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);

export const normalizeSchedule = (raw: unknown, fallbackRepeat: Repeat = "once"): Schedule => {
    const r = obj(raw);
    const repeat: Repeat = (["once", "daily", "weekly", "monthly"] as const).includes(r.repeat as Repeat) ? (r.repeat as Repeat) : fallbackRepeat;
    const days = Array.isArray(r.days) ? (r.days.filter((d) => WEEKDAYS.includes(d as Weekday)) as Weekday[]) : [];
    const dom = typeof r.day_of_month === "number" ? Math.min(31, Math.max(1, Math.round(r.day_of_month))) : 1;
    return {
        repeat,
        time: /^\d{1,2}:\d{2}$/.test(str(r.time)) ? str(r.time) : "09:00",
        date: /^\d{4}-\d{2}-\d{2}$/.test(str(r.date)) ? str(r.date) : "",
        days,
        day_of_month: dom,
    };
};

const daysInMonth = (date: string) => {
    const [y, m] = date.split("-").map(Number);
    return new Date(Date.UTC(y!, m!, 0)).getUTCDate();
};

/** Does the schedule fire on this local date? */
export const firesOnDate = (s: Schedule, date: string): boolean => {
    switch (s.repeat) {
        case "once": return s.date === date;
        case "daily": return true;
        case "weekly": return s.days.includes(weekdayOf(date));
        case "monthly": return Number(date.slice(8, 10)) === Math.min(s.day_of_month, daysInMonth(date));
    }
};

/**
 * Should it run now? `lastSlot` is the local date it last ran, so each date fires at
 * most once, and a slot missed by up to CATCH_UP_MINUTES (restart) still fires.
 */
export const isDue = (s: Schedule, z: ZonedNow, lastSlot: string | undefined): boolean => {
    const t = parseClock(s.time);
    if (t === null || lastSlot === z.date || !firesOnDate(s, z.date)) return false;
    return z.minutes >= t && z.minutes - t <= CATCH_UP_MINUTES;
};

/** Upcoming run instants (UTC), skipping a slot that already ran. */
export const nextRuns = (s: Schedule, timeZone: string, now: Date, count: number, lastSlot?: string): Date[] => {
    const out: Date[] = [];
    const today = zonedNow(now, timeZone).date;
    const horizon = s.repeat === "once" ? 3660 : 400;
    for (let i = 0; i <= horizon && out.length < count; i++) {
        const date = addDays(today, i);
        if (date === lastSlot || !firesOnDate(s, date)) continue;
        const at = zonedToUtc(date, s.time, timeZone);
        // still allow a run within the catch-up window to show as "now"
        if (at.getTime() >= now.getTime() - CATCH_UP_MINUTES * 60_000) out.push(at);
        if (s.repeat === "once") break;
    }
    return out;
};

/** The latest date before `date` on which the schedule fires (null if none in the past year). */
export const previousFireDate = (s: Schedule, date: string): string | null => {
    for (let i = 1; i <= 400; i++) {
        const d = addDays(date, -i);
        if (firesOnDate(s, d)) return d;
    }
    return null;
};
