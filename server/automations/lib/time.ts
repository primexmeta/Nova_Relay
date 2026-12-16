// Timezone-aware wall-clock helpers for scheduled automations. Schedules are
// stored as local times ("09:30") in an IANA timezone (default Asia/Kolkata).

export const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export interface ZonedNow {
    /** YYYY-MM-DD in the zone */
    date: string;
    weekday: Weekday;
    dayOfMonth: number;
    /** minutes since local midnight */
    minutes: number;
}

const partsIn = (instant: Date, timeZone: string) => {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric", month: "2-digit", day: "2-digit",
        weekday: "short", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
    }).formatToParts(instant);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    return {
        year: Number(get("year")), month: Number(get("month")), day: Number(get("day")),
        hour: Number(get("hour")), minute: Number(get("minute")), second: Number(get("second")),
        weekday: get("weekday").toLowerCase().slice(0, 3) as Weekday,
    };
};

export const isValidTimeZone = (tz: string): boolean => {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: tz });
        return true;
    } catch {
        return false;
    }
};

const safeTz = (tz: string) => (isValidTimeZone(tz) ? tz : "UTC");

export const zonedNow = (now: Date, timeZone: string): ZonedNow => {
    const p = partsIn(now, safeTz(timeZone));
    const pad = (n: number) => String(n).padStart(2, "0");
    return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, weekday: p.weekday, dayOfMonth: p.day, minutes: p.hour * 60 + p.minute };
};

/** "09:30" → 570; invalid → null */
export const parseClock = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm?.trim() ?? "");
    if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) return null;
    return Number(m[1]) * 60 + Number(m[2]);
};

/** Local date + time in a zone → the UTC instant. Handles DST by re-checking the offset. */
export const zonedToUtc = (date: string, time: string, timeZone: string): Date => {
    const [y, mo, d] = date.split("-").map(Number);
    const mins = parseClock(time) ?? 0;
    const tz = safeTz(timeZone);
    const wallAsUtc = Date.UTC(y!, mo! - 1, d!, Math.floor(mins / 60), mins % 60);
    let guess = wallAsUtc;
    for (let i = 0; i < 2; i++) {
        const p = partsIn(new Date(guess), tz);
        const shownAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
        guess += wallAsUtc - shownAsUtc;
    }
    return new Date(guess);
};

/** YYYY-MM-DD + n days */
export const addDays = (date: string, n: number): string => {
    const t = Date.parse(date + "T00:00:00Z") + n * 86_400_000;
    return new Date(t).toISOString().slice(0, 10);
};

export const weekdayOf = (date: string): Weekday => WEEKDAYS[new Date(date + "T00:00:00Z").getUTCDay()]!;

/** How late a job may still fire after its slot (e.g. the worker restarted at that minute). */
export const CATCH_UP_MINUTES = 15;
