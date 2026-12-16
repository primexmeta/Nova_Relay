// Pure schedule maths for Scheduled actions — no WhatsApp or DB access.

import { zonedNow } from "../lib/time";
import type { ScheduledItem } from "./config";

export { firesOnDate, isDue, nextRuns } from "../lib/schedule";

/** "919876543210", "+91 98765 43210" → "919876543210@c.us"; too short → null */
export const numberToChatId = (n: string): string | null => {
    const digits = n.replace(/\D/g, "");
    return digits.length >= 8 ? `${digits}@c.us` : null;
};

export const recipientsOf = (item: ScheduledItem): string[] => {
    const ids = [...item.numbers.map(numberToChatId), ...item.groups.map((g) => g.id)].filter((x): x is string => !!x);
    return Array.from(new Set(ids));
};

const DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

/** Fills {{date}}, {{day}}, {{time}} with the local values at send time. */
export const renderMessage = (message: string, now: Date, timeZone: string): string => {
    const z = zonedNow(now, timeZone);
    const vars: Record<string, string> = {
        date: z.date.split("-").reverse().join("-"),
        day: DAY_NAMES[z.weekday],
        time: `${String(Math.floor(z.minutes / 60)).padStart(2, "0")}:${String(z.minutes % 60).padStart(2, "0")}`,
    };
    return message.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => vars[k] ?? m);
};
