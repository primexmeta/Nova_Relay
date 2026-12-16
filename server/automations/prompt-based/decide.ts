// Pure decision logic for the Prompt-based automation — shared by the live
// WhatsApp processor and the dashboard preview so both behave identically.

import type { PromptAutomationConfig } from "./config";

const normalise = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word/phrase match, case-insensitive ("hi" does not match "this"). */
export const containsKeyword = (body: string, keywords: string[]): string | null => {
    const b = normalise(body);
    for (const raw of keywords) {
        const kw = normalise(raw);
        if (kw && new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(kw)}($|[^\\p{L}\\p{N}])`, "u").test(b)) return raw;
    }
    return null;
};

const digits = (s: string) => s.replace(/\D/g, "");

/** "919876543210@c.us" is excluded by "+91 98765 43210" or by "9876543210". */
export const isExcludedNumber = (contactId: string, excluded: string[]): boolean => {
    const contact = digits(contactId.split("@")[0] ?? "");
    return excluded.some((n) => {
        const d = digits(n);
        return d.length >= 6 && (contact === d || contact.endsWith(d));
    });
};

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

const clock = (hhmm: string): number | null => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
    return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
};

const zoned = (now: Date, timeZone: string): { day: string; minutes: number } => {
    try {
        const parts = new Intl.DateTimeFormat("en-US", {
            timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        }).formatToParts(now);
        const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
        return { day: get("weekday").toLowerCase().slice(0, 3), minutes: Number(get("hour")) * 60 + Number(get("minute")) };
    } catch {
        return zoned(now, "UTC"); // bad timezone in config — don't crash the reply path
    }
};

/** True when the AI is allowed to reply right now. Supports overnight windows (22:00–06:00). */
export const isWithinActiveHours = (hours: PromptAutomationConfig["active_hours"], now: Date): boolean => {
    if (!hours.enabled) return true;
    const s = clock(hours.start);
    const e = clock(hours.end);
    if (s === null || e === null) return true;
    const z = zoned(now, hours.timezone);
    const dayOk = (d: string) => hours.days.length === 0 || hours.days.includes(d);
    if (s === e) return dayOk(z.day); // 00:00–00:00 = the whole day
    if (s < e) return dayOk(z.day) && z.minutes >= s && z.minutes < e;
    if (z.minutes >= s) return dayOk(z.day);
    if (z.minutes < e) return dayOk(WEEKDAYS[(WEEKDAYS.indexOf(z.day) + 6) % 7]!);
    return false;
};

export type Decision =
    | { action: "handover"; text: string; keyword: string }
    | { action: "paused" }
    | { action: "fallback"; text: string; topic: string }
    | { action: "silent"; topic: string }
    | { action: "ai" };

/**
 * What to do with one incoming message (after excluded-number / active-hours checks).
 * `paused` = a human took over this chat recently.
 */
export const decide = (cfg: PromptAutomationConfig, body: string, paused: boolean): Decision => {
    if (cfg.handover.enabled) {
        const kw = containsKeyword(body, cfg.handover.keywords);
        if (kw) return { action: "handover", text: cfg.handover.message, keyword: kw };
    }
    if (paused) return { action: "paused" };
    const topic = containsKeyword(body, cfg.restricted_topics);
    if (topic) {
        return cfg.fallback_mode === "reply" && cfg.fallback_message.trim()
            ? { action: "fallback", text: cfg.fallback_message, topic }
            : { action: "silent", topic };
    }
    return { action: "ai" };
};
