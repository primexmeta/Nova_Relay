import { WEEKDAYS, type BusinessHoursConfig, type Weekday } from "./config";

const DAY_INDEX: Record<string, Weekday> = { Sun: "sun", Mon: "mon", Tue: "tue", Wed: "wed", Thu: "thu", Fri: "fri", Sat: "sat" };

/** HH:MM in the config's timezone, right now. Pure function of (config, now) so it's testable without mocking the clock globally. */
const nowInZone = (timezone: string, now: Date): { weekday: Weekday; minutes: number } => {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    const weekday = DAY_INDEX[get("weekday")] ?? "sun";
    const [h, m] = [Number(get("hour")), Number(get("minute"))];
    return { weekday, minutes: h * 60 + m };
};

const toMinutes = (hhmm: string): number => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
};

/** False whenever today is disabled or the time falls outside [open, close) for the config's timezone. */
export const isWithinBusinessHours = (config: BusinessHoursConfig, now: Date): boolean => {
    const { weekday, minutes } = nowInZone(config.timezone, now);
    const day = config.hours[weekday];
    if (!day?.enabled) return false;
    return minutes >= toMinutes(day.open) && minutes < toMinutes(day.close);
};

/** Human-readable summary of the week's hours, e.g. for {{hours}} in the away message. */
export const summarizeHours = (config: BusinessHoursConfig): string => {
    const open = WEEKDAYS.filter((w) => config.hours[w].enabled);
    const firstDay = open[0];
    if (!firstDay) return "closed";
    const first = config.hours[firstDay];
    const lastDay = open[open.length - 1]!;
    const sameEveryDay = open.every((w) => config.hours[w].open === first.open && config.hours[w].close === first.close);
    const label = (w: Weekday) => w.charAt(0).toUpperCase() + w.slice(1);
    if (sameEveryDay) return `${label(firstDay)}–${label(lastDay)} ${first.open}–${first.close}`;
    return open.map((w) => `${label(w)} ${config.hours[w]!.open}–${config.hours[w]!.close}`).join(", ");
};
