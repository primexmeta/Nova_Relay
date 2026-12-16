import { WEEKDAYS, type BusinessHoursConfig, type Weekday } from "./config";

const DAY_INDEX: Record<string, Weekday> = { Sun: "sun", Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat" };

/** True when Intl knows the IANA timezone name (a bad one would throw a RangeError). */
export const isValidTimezone = (timezone: string): boolean => {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: timezone });
        return true;
    } catch {
        return false;
    }
};

/** HH:MM in the config's timezone, right now. Pure function of (config, now) so it's testable without mocking the clock globally. */
const nowInZone = (timezone: string, now: Date): { weekday: Weekday; minutes: number } => {
    // a bad timezone in a stored config must not throw out of the message processor
    const zone = isValidTimezone(timezone) ? timezone : "UTC";
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const weekday = DAY_INDEX[get("weekday")] ?? "sun";
    const [h, m] = [Number(get("hour")) % 24, Number(get("minute"))];
    return { weekday, minutes: h * 60 + m };
};

/** "09:30" → 570; "24:00" → 1440 (end of day); anything else → null. */
export const toMinutes = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm ?? "").trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (min > 59 || h > 24 || (h === 24 && min !== 0)) return null;
    return h * 60 + min;
};

/**
 * Open when now falls in today's [open, close) window, in the config's timezone.
 * A close at or before the open time runs past midnight (18:00–02:00 = until 2am the next day,
 * 09:00–00:00 = until midnight); open == close means open all day. A day with an unreadable
 * time counts as closed.
 */
export const isWithinBusinessHours = (config: BusinessHoursConfig, now: Date): boolean => {
    const { weekday, minutes } = nowInZone(config.timezone, now);
    const today = config.hours[weekday];
    if (today?.enabled) {
        const open = toMinutes(today.open);
        const close = toMinutes(today.close);
        if (open !== null && close !== null) {
            if (open === close) return true;
            if (open < close ? minutes >= open && minutes < close : minutes >= open) return true;
        }
    }
    // the tail of yesterday's overnight window (e.g. Friday 18:00–02:00, now Saturday 01:00)
    const yesterday = config.hours[WEEKDAYS[(WEEKDAYS.indexOf(weekday) + 6) % 7]!];
    if (yesterday?.enabled) {
        const open = toMinutes(yesterday.open);
        const close = toMinutes(yesterday.close);
        if (open !== null && close !== null && close < open && minutes < close) return true;
    }
    return false;
};

// Monday first, as people read a week
const WEEK_ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** Human-readable summary of the week's hours, e.g. for {{hours}} in the away message. */
export const summarizeHours = (config: BusinessHoursConfig): string => {
    const open = WEEK_ORDER.filter((w) => config.hours[w]?.enabled);
    const firstDay = open[0];
    if (!firstDay) return "closed";
    const first = config.hours[firstDay];
    const lastDay = open[open.length - 1]!;
    const sameEveryDay = open.every((w) => config.hours[w].open === first.open && config.hours[w].close === first.close);
    const label = (w: Weekday) => w.charAt(0).toUpperCase() + w.slice(1);
    const times = (w: Weekday) => `${config.hours[w].open}–${config.hours[w].close}`;
    if (sameEveryDay) {
        if (open.length === 7) return `Every day ${times(firstDay)}`;
        if (open.length === 1) return `${label(firstDay)} ${times(firstDay)}`;
        // "Mon–Fri" only when the days really are consecutive (Mon, Wed, Fri is not Mon–Fri)
        const consecutive = WEEK_ORDER.indexOf(lastDay) - WEEK_ORDER.indexOf(firstDay) === open.length - 1;
        return consecutive ? `${label(firstDay)}–${label(lastDay)} ${times(firstDay)}` : `${open.map(label).join(", ")} ${times(firstDay)}`;
    }
    return open.map((w) => `${label(w)} ${times(w)}`).join(", ");
};
