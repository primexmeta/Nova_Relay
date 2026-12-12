import { describe, expect, test } from "bun:test";
import { normalizeGiveawayConfig } from "./config";
import { isEntryMessage, pickWinners, statusOf, windowOf } from "./draw";

const IST = "Asia/Kolkata";
const cfg = normalizeGiveawayConfig({
    items: [{
        id: "g1", prize: "iPhone", keyword: "#JOIN", groups: [{ id: "1@g.us", name: "Fans" }],
        start_at: "2026-10-20T10:00", end_at: "2026-10-21T10:00", winners_count: 2,
    }],
});
const g = cfg.items[0]!;

describe("normalize", () => {
    test("keyword lowercased, defaults filled, bad groups dropped", () => {
        expect(g.keyword).toBe("#join");
        expect(g.ack).toBe("react");
        expect(g.messages.winner_dm.enabled).toBe(true);
        expect(normalizeGiveawayConfig({ items: [{ groups: [{ id: "x@c.us" }], winners_count: 99 }] }).items[0]).toMatchObject({ groups: [], winners_count: 20 });
    });
});

describe("timing", () => {
    test("window converts local IST to UTC", () => {
        expect(windowOf(g, IST)?.start.toISOString()).toBe("2026-10-20T04:30:00.000Z");
    });
    test("status through the lifecycle", () => {
        expect(statusOf(g, IST, new Date("2026-10-20T04:00:00Z"), null)).toBe("scheduled");
        expect(statusOf(g, IST, new Date("2026-10-20T05:00:00Z"), null)).toBe("running");
        expect(statusOf(g, IST, new Date("2026-10-21T05:00:00Z"), null)).toBe("drawing");
        expect(statusOf(g, IST, new Date("2026-10-21T05:00:00Z"), { drawn_at: 1 })).toBe("ended");
    });
    test("draft when prize/groups/dates missing or end before start", () => {
        expect(statusOf({ ...g, prize: "" }, IST, new Date(), null)).toBe("draft");
        expect(statusOf({ ...g, end_at: "2026-10-19T10:00" }, IST, new Date(), null)).toBe("draft");
    });
});

describe("entries & winners", () => {
    test("isEntryMessage", () => {
        expect(isEntryMessage("#join", "#join")).toBe(true);
        expect(isEntryMessage("#JOIN please", "#join")).toBe(true);
        expect(isEntryMessage("#joined", "#join")).toBe(false);
    });
    test("pickWinners: distinct, respects count and exclusions", () => {
        const w = pickWinners(["a", "b", "c", "c"], 5);
        expect(new Set(w).size).toBe(3);
        expect(pickWinners(["a", "b"], 1, ["a"])).toEqual(["b"]);
        expect(pickWinners([], 3)).toEqual([]);
    });
    test("pickWinners is roughly uniform", () => {
        const hits: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };
        for (let i = 0; i < 4000; i++) hits[pickWinners(["a", "b", "c", "d"], 1)[0]!]!++;
        for (const n of Object.values(hits)) expect(n).toBeGreaterThan(800);
    });
});

describe("react to enter", () => {
    const { eligibleEntrants, reactionCounts } = require("./draw") as typeof import("./draw");
    const run = { start_messages: { "1@g.us": "msg1", "2@g.us": "msg2" } };
    test("only reactions on a start message count; removed or wrong emoji do not", () => {
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "" }, run, "msg1", "🔥")).toBe(true);
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "" }, run, "other", "🔥")).toBe(false);
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "" }, run, "msg2", "")).toBe(false);
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "❤️" }, run, "msg1", "🔥")).toBe(false);
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "❤️" }, run, "msg1", "❤️")).toBe(true);
        expect(reactionCounts({ require_reaction: true, reaction_emoji: "" }, null, "msg1", "🔥")).toBe(false);
    });
    test("draw keeps entrants who still have the reaction and enough invites", () => {
        const facts = { invites: new Map([["a", 3], ["b", 1], ["c", 5]]), reacted: new Set(["a", "b"]) };
        expect(eligibleEntrants({ min_invites: 3, require_reaction: true }, ["a", "b", "c"], facts)).toEqual(["a"]);
        expect(eligibleEntrants({ min_invites: 0, require_reaction: true }, ["a", "b", "c"], facts)).toEqual(["a", "b"]);
        expect(eligibleEntrants({ min_invites: 3, require_reaction: false }, ["a", "b", "c"], facts)).toEqual(["a", "c"]);
        expect(eligibleEntrants({ min_invites: 0, require_reaction: false }, ["a", "b", "c"], facts)).toEqual(["a", "b", "c"]);
    });
    test("normalize fills the new fields", () => {
        const c = normalizeGiveawayConfig({ items: [{ require_reaction: true, reaction_emoji: " ❤️ " }, {}] });
        expect(c.items[0]).toMatchObject({ require_reaction: true, reaction_emoji: "❤️" });
        expect(c.items[1]).toMatchObject({ require_reaction: false, reaction_emoji: "" });
        expect(c.items[1]!.messages.not_reacted).toContain("react");
    });
});
