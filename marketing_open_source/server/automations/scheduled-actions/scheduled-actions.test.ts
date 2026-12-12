import { describe, expect, test } from "bun:test";
import { zonedNow, zonedToUtc } from "../lib/time";
import { normalizeScheduledConfig, type Schedule, type ScheduledItem } from "./config";
import { firesOnDate, isDue, nextRuns, numberToChatId, recipientsOf, renderMessage } from "./schedule";

const IST = "Asia/Kolkata";
const sched = (s: Partial<Schedule>): Schedule => ({ repeat: "daily", time: "09:00", date: "", days: [], day_of_month: 1, ...s });

describe("time helpers", () => {
    test("zonedToUtc converts IST wall clock to UTC", () => {
        expect(zonedToUtc("2026-10-17", "09:00", IST).toISOString()).toBe("2026-10-17T03:30:00.000Z");
    });
    test("zonedToUtc handles DST (New York, summer vs winter)", () => {
        expect(zonedToUtc("2026-07-01", "09:00", "America/New_York").toISOString()).toBe("2026-07-01T13:00:00.000Z");
        expect(zonedToUtc("2026-12-01", "09:00", "America/New_York").toISOString()).toBe("2026-12-01T14:00:00.000Z");
    });
    test("zonedNow", () => {
        expect(zonedNow(new Date("2026-10-17T03:30:00Z"), IST)).toMatchObject({ date: "2026-10-17", weekday: "sat", minutes: 540, dayOfMonth: 17 });
    });
});

describe("firesOnDate", () => {
    test("weekly / monthly / once", () => {
        expect(firesOnDate(sched({ repeat: "weekly", days: ["sat"] }), "2026-10-17")).toBe(true);
        expect(firesOnDate(sched({ repeat: "weekly", days: ["mon"] }), "2026-10-17")).toBe(false);
        expect(firesOnDate(sched({ repeat: "once", date: "2026-10-17" }), "2026-10-17")).toBe(true);
        expect(firesOnDate(sched({ repeat: "monthly", day_of_month: 17 }), "2026-10-17")).toBe(true);
    });
    test("monthly day 31 falls back to the last day of short months", () => {
        expect(firesOnDate(sched({ repeat: "monthly", day_of_month: 31 }), "2026-02-28")).toBe(true);
        expect(firesOnDate(sched({ repeat: "monthly", day_of_month: 31 }), "2026-03-30")).toBe(false);
    });
});

describe("isDue", () => {
    const z = (iso: string) => zonedNow(new Date(iso), IST);
    test("fires at the slot and within the catch-up window, once per day", () => {
        expect(isDue(sched({}), z("2026-10-17T03:29:00Z"), undefined)).toBe(false); // 08:59
        expect(isDue(sched({}), z("2026-10-17T03:30:00Z"), undefined)).toBe(true); // 09:00
        expect(isDue(sched({}), z("2026-10-17T03:40:00Z"), undefined)).toBe(true); // 09:10 catch-up
        expect(isDue(sched({}), z("2026-10-17T03:50:00Z"), undefined)).toBe(false); // 09:20 too late
        expect(isDue(sched({}), z("2026-10-17T03:31:00Z"), "2026-10-17")).toBe(false); // already ran
    });
});

describe("nextRuns", () => {
    const now = new Date("2026-10-17T04:00:00Z"); // 09:30 IST Saturday
    test("daily skips today's slot that already passed", () => {
        expect(nextRuns(sched({}), IST, now, 2).map((d) => d.toISOString())).toEqual([
            "2026-10-18T03:30:00.000Z", "2026-10-19T03:30:00.000Z",
        ]);
    });
    test("once in the past has no runs; once already sent has none", () => {
        expect(nextRuns(sched({ repeat: "once", date: "2026-10-10" }), IST, now, 3)).toEqual([]);
        expect(nextRuns(sched({ repeat: "once", date: "2026-10-20" }), IST, now, 3, "2026-10-20")).toEqual([]);
        expect(nextRuns(sched({ repeat: "once", date: "2026-10-20" }), IST, now, 3)).toHaveLength(1);
    });
    test("weekly picks the right weekdays", () => {
        const runs = nextRuns(sched({ repeat: "weekly", days: ["mon", "wed"] }), IST, now, 3);
        expect(runs.map((d) => zonedNow(d, IST).weekday)).toEqual(["mon", "wed", "mon"]);
    });
});

describe("recipients & message", () => {
    test("numbers normalised, groups kept, duplicates removed", () => {
        const item = {
            numbers: ["+91 98765 43210", "919876543210", "123"],
            groups: [{ id: "120363@g.us", name: "G" }],
        } as unknown as ScheduledItem;
        expect(recipientsOf(item)).toEqual(["919876543210@c.us", "120363@g.us"]);
        expect(numberToChatId("12")).toBeNull();
    });
    test("placeholders", () => {
        expect(renderMessage("Good morning! {{day}} {{date}} {{x}}", new Date("2026-10-17T03:30:00Z"), IST)).toBe("Good morning! Saturday 17-10-2026 {{x}}");
    });
    test("normalize drops bad groups / timezone", () => {
        const c = normalizeScheduledConfig({ timezone: "Nope/Zone", items: [{ groups: [{ id: "x@c.us" }], schedule: { repeat: "weird" } }] });
        expect(c.timezone).toBe("Asia/Kolkata");
        expect(c.items[0]!.groups).toEqual([]);
        expect(c.items[0]!.schedule.repeat).toBe("once");
    });
});
