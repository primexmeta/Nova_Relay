// Config contract for the "Weekly digest" card (automations.key = 'weekly_digest').
// A single scheduled summary message to one recipient, tying together leads, bookings,
// support tickets and sentiment tags from the past 7 days -- not reactive to any chat.

import { normalizeSchedule, type Schedule } from "../lib/schedule";

export interface WeeklyDigestSections {
    leads: boolean;
    bookings: boolean;
    tickets: boolean;
    sentiment: boolean;
}

export interface WeeklyDigestConfig {
    recipient: string;
    timezone: string;
    schedule: Schedule;
    sections: WeeklyDigestSections;
}

export const DEFAULT_WEEKLY_DIGEST_CONFIG: WeeklyDigestConfig = {
    recipient: "",
    timezone: "Asia/Kolkata",
    schedule: { repeat: "weekly", time: "09:00", date: "", days: ["mon"], day_of_month: 1 },
    sections: { leads: true, bookings: true, tickets: true, sentiment: true },
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export function normalizeWeeklyDigestConfig(raw: unknown): WeeklyDigestConfig {
    const r = obj(raw);
    const d = DEFAULT_WEEKLY_DIGEST_CONFIG;
    const s = obj(r.sections);
    return {
        recipient: typeof r.recipient === "string" ? r.recipient : d.recipient,
        timezone: typeof r.timezone === "string" && r.timezone.trim() ? r.timezone : d.timezone,
        schedule: normalizeSchedule(r.schedule, "weekly"),
        sections: {
            leads: typeof s.leads === "boolean" ? s.leads : d.sections.leads,
            bookings: typeof s.bookings === "boolean" ? s.bookings : d.sections.bookings,
            tickets: typeof s.tickets === "boolean" ? s.tickets : d.sections.tickets,
            sentiment: typeof s.sentiment === "boolean" ? s.sentiment : d.sections.sentiment,
        },
    };
}
