import { describe, expect, test } from "vitest";
import { DEFAULT_BUSINESS_HOURS_CONFIG, normalizeBusinessHoursConfig, type BusinessHoursConfig, type DayHours, type Weekday } from "./config";
import { isWithinBusinessHours, summarizeHours, toMinutes } from "./engine";

const closed: DayHours = { enabled: false, open: "09:00", close: "18:00" };
const week = (days: Partial<Record<Weekday, DayHours>>, timezone = "UTC"): BusinessHoursConfig =>
    normalizeBusinessHoursConfig({
        timezone,
        hours: { sun: closed, mon: closed, tue: closed, wed: closed, thu: closed, fri: closed, sat: closed, ...days },
        away_message: "x",
    });
const open = (o: string, c: string): DayHours => ({ enabled: true, open: o, close: c });
// 2026-12-18 is a Friday; 2026-12-19 a Saturday
const at = (iso: string) => new Date(iso);

describe("isWithinBusinessHours", () => {
    test("plain window [open, close)", () => {
        const cfg = week({ fri: open("09:00", "18:00") });
        expect(isWithinBusinessHours(cfg, at("2026-12-18T08:59:00Z"))).toBe(false);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T09:00:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T17:59:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T18:00:00Z"))).toBe(false);
        expect(isWithinBusinessHours(cfg, at("2026-12-19T10:00:00Z"))).toBe(false); // Saturday closed
    });

    test("overnight window runs into the next day, even when that day is closed", () => {
        const cfg = week({ fri: open("18:00", "02:00") });
        expect(isWithinBusinessHours(cfg, at("2026-12-18T17:00:00Z"))).toBe(false);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T23:30:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-19T01:59:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-19T02:00:00Z"))).toBe(false);
        // Thursday night is not covered: Thursday is closed
        expect(isWithinBusinessHours(cfg, at("2026-12-18T01:00:00Z"))).toBe(false);
    });

    test("closing at midnight (00:00 or 24:00) means until the end of the day", () => {
        for (const close of ["00:00", "24:00"]) {
            const cfg = week({ fri: open("09:00", close) });
            expect(isWithinBusinessHours(cfg, at("2026-12-18T23:59:00Z"))).toBe(true);
            expect(isWithinBusinessHours(cfg, at("2026-12-19T00:00:00Z"))).toBe(false);
        }
    });

    test("open == close means open all day", () => {
        const cfg = week({ fri: open("00:00", "00:00") });
        expect(isWithinBusinessHours(cfg, at("2026-12-18T00:00:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T23:59:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-19T00:00:00Z"))).toBe(false);
    });

    test("uses the configured timezone, including its day boundary", () => {
        // Friday 09:00–18:00 in Kolkata (UTC+5:30) = 03:30–12:30 UTC
        const cfg = week({ fri: open("09:00", "18:00") }, "Asia/Kolkata");
        expect(isWithinBusinessHours(cfg, at("2026-12-18T03:29:00Z"))).toBe(false);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T03:30:00Z"))).toBe(true);
        expect(isWithinBusinessHours(cfg, at("2026-12-18T12:30:00Z"))).toBe(false);
        // New York (UTC-5): Friday 20:00 local is Saturday 01:00 UTC
        const ny = week({ fri: open("19:00", "21:00") }, "America/New_York");
        expect(isWithinBusinessHours(ny, at("2026-12-19T01:00:00Z"))).toBe(true);
    });

    test("an unknown timezone falls back to UTC instead of throwing", () => {
        const cfg = week({ fri: open("09:00", "18:00") }, "Mars/Olympus");
        expect(() => isWithinBusinessHours(cfg, at("2026-12-18T10:00:00Z"))).not.toThrow();
        expect(isWithinBusinessHours(cfg, at("2026-12-18T10:00:00Z"))).toBe(true);
    });

    test("an unreadable time counts as closed", () => {
        const cfg = week({ fri: open("", "18:00") });
        expect(isWithinBusinessHours(cfg, at("2026-12-18T10:00:00Z"))).toBe(false);
    });
});

describe("toMinutes", () => {
    test("parses HH:MM and 24:00 only", () => {
        expect(toMinutes("9:05")).toBe(545);
        expect(toMinutes("24:00")).toBe(1440);
        expect(toMinutes("24:30")).toBeNull();
        expect(toMinutes("12:60")).toBeNull();
        expect(toMinutes("")).toBeNull();
    });
});

describe("summarizeHours", () => {
    test("default week reads Mon–Fri", () => {
        expect(summarizeHours(DEFAULT_BUSINESS_HOURS_CONFIG)).toBe("Mon–Fri 09:00–18:00");
    });
    test("non-consecutive days are listed, not shown as a range", () => {
        expect(summarizeHours(week({ mon: open("09:00", "18:00"), wed: open("09:00", "18:00"), fri: open("09:00", "18:00") }))).toBe("Mon, Wed, Fri 09:00–18:00");
    });
    test("different hours per day, one day, every day, none", () => {
        expect(summarizeHours(week({ mon: open("09:00", "18:00"), tue: open("10:00", "14:00") }))).toBe("Mon 09:00–18:00, Tue 10:00–14:00");
        expect(summarizeHours(week({ sat: open("10:00", "14:00") }))).toBe("Sat 10:00–14:00");
        const all = open("08:00", "20:00");
        expect(summarizeHours(week({ sun: all, mon: all, tue: all, wed: all, thu: all, fri: all, sat: all }))).toBe("Every day 08:00–20:00");
        expect(summarizeHours(week({}))).toBe("closed");
    });
});
