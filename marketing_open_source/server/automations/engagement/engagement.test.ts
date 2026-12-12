import { describe, expect, test } from "bun:test";
import { previousFireDate } from "../lib/schedule";
import { normalizeEngagementConfig, type Quiz } from "./config";
import {
    boardText, challengeForDate, liveStreak, parseAnswer, pollResultsText, questionIndexFor, quizRevealText, recordDone, startsWithKeyword, tallyVotes,
} from "./logic";

describe("normalize", () => {
    test("types, defaults and invalid quiz questions", () => {
        const c = normalizeEngagementConfig({
            items: [
                { type: "daily_challenge" },
                { type: "quiz", questions: [{ question: "2+2?", options: ["3", "4"], correct: 5 }, { question: "no options", options: ["x"] }] },
                { type: "poll", options: ["A", "A", "B"] },
            ],
        });
        expect(c.items.map((a) => a.type)).toEqual(["daily_challenge", "quiz", "poll"]);
        expect(c.items[0]!.schedule.repeat).toBe("daily");
        const quiz = c.items[1] as Quiz;
        expect(quiz.questions).toHaveLength(1);
        expect(quiz.questions[0]!.correct).toBe(1); // clamped to last option
        expect((c.items[2] as { options: string[] }).options).toEqual(["A", "B"]);
    });
});

describe("daily challenge", () => {
    test("rotates one challenge per day", () => {
        const list = ["a", "b", "c"];
        const d1 = challengeForDate(list, "2026-10-17");
        const d2 = challengeForDate(list, "2026-10-18");
        expect(d1).not.toBe(d2);
        expect(challengeForDate(list, "2026-10-20")).toBe(d1);
        expect(challengeForDate([], "2026-10-17")).toBeNull();
    });

    test("streak continues across non-challenge days (Mon–Fri schedule)", () => {
        const weekdays = { repeat: "weekly" as const, time: "08:00", date: "", days: ["mon", "tue", "wed", "thu", "fri"] as any, day_of_month: 1 };
        // Fri 2026-10-16 → Mon 2026-10-19
        expect(previousFireDate(weekdays, "2026-10-19")).toBe("2026-10-16");
        const fri = recordDone(null, "2026-10-16", previousFireDate(weekdays, "2026-10-16")).data;
        const mon = recordDone(fri, "2026-10-19", previousFireDate(weekdays, "2026-10-19"));
        expect(mon.data.streak).toBe(2);
    });

    test("missed day resets, same day doesn't double count", () => {
        const s1 = recordDone(null, "2026-10-17", "2026-10-16").data;
        expect(recordDone(s1, "2026-10-17", "2026-10-16").counted).toBe(false);
        expect(recordDone(s1, "2026-10-19", "2026-10-18").data).toMatchObject({ streak: 1, total: 2, best: 1 });
        expect(liveStreak(s1, "2026-10-19", "2026-10-18")).toBe(0);
        expect(liveStreak(s1, "2026-10-18", "2026-10-17")).toBe(1);
    });

    test("done keyword", () => {
        expect(startsWithKeyword("Done!", ["done"])).toBe(true);
        expect(startsWithKeyword("✅", ["✅"])).toBe(true);
        expect(startsWithKeyword("not done", ["done"])).toBe(false);
    });
});

describe("quiz", () => {
    const q = { id: "q", question: "Capital of France?", options: ["Berlin", "Paris", "Rome"], correct: 1, explanation: "Paris since 508 AD" };
    test("parseAnswer accepts letter, number, text", () => {
        expect(parseAnswer("b", q.options)).toBe(1);
        expect(parseAnswer("B)", q.options)).toBe(1);
        expect(parseAnswer("3", q.options)).toBe(2);
        expect(parseAnswer("paris", q.options)).toBe(1);
        expect(parseAnswer("d", q.options)).toBeNull();
        expect(parseAnswer("I think B", q.options)).toBeNull();
    });
    test("sequence order cycles", () => {
        expect([0, 1, 2, 3].map((r) => questionIndexFor(3, "sequence", r, () => 0))).toEqual([0, 1, 2, 0]);
    });
    test("reveal text", () => {
        const r = quizRevealText(q, ["91@c.us"], 3);
        expect(r.text).toContain("✅ *Answer:* B) Paris");
        expect(r.text).toContain("💡 Paris since 508 AD");
        expect(r.text).toContain("Correct (1/3): @91");
        expect(quizRevealText(q, [], 0).text).toContain("No answers");
    });
});

describe("poll", () => {
    test("tally counts each voter's selection once", () => {
        expect(tallyVotes(["A", "B", "C"], [[0], [0, 2], [2, 2], []])).toEqual([2, 0, 2]);
    });
    test("results text", () => {
        const t = pollResultsText("Best day?", ["Sat", "Sun"], [3, 1], 4);
        expect(t).toContain("Sat — *75%* (3)");
        expect(t).toContain("4 vote(s)");
    });
});

describe("boardText", () => {
    test("sorted with medals, zero hidden", () => {
        const { text, mentions } = boardText("T", [{ id: "1@c.us", value: 2 }, { id: "2@c.us", value: 5 }, { id: "3@c.us", value: 0 }], "pts", "empty");
        expect(text).toContain("🥇 @2 — *5* pts");
        expect(mentions).toEqual(["2@c.us", "1@c.us"]);
        expect(boardText("T", [], "pts", "empty").text).toContain("empty");
    });
});
