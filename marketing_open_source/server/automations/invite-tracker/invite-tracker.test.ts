import { describe, expect, test } from "bun:test";
import { zonedNow } from "../lib/time";
import { DEFAULT_INVITE_CONFIG, normalizeInviteConfig } from "./config";
import { appliesTo, creditedMembers, crossedMilestone, isAutoPostDue, leaderboardText, matchesCommand, myInvitesText } from "./tracker";

const cfg = normalizeInviteConfig({});

describe("creditedMembers", () => {
    test("only 'add' by someone else counts", () => {
        expect(creditedMembers("add", "a@c.us", ["b@c.us", "c@c.us"], "bot@c.us", false)).toEqual(["b@c.us", "c@c.us"]);
        expect(creditedMembers("invite", "b@c.us", ["b@c.us"], "bot@c.us", false)).toEqual([]); // link join
        expect(creditedMembers("add", "a@c.us", ["a@c.us"], "bot@c.us", false)).toEqual([]);
    });
    test("bot's own adds are ignored unless enabled", () => {
        expect(creditedMembers("add", "bot@c.us", ["b@c.us"], "bot@c.us", false)).toEqual([]);
        expect(creditedMembers("add", "bot@c.us", ["b@c.us"], "bot@c.us", true)).toEqual(["b@c.us"]);
    });
});

describe("crossedMilestone", () => {
    test("returns the highest milestone crossed", () => {
        expect(crossedMilestone([5, 10], 4, 5)).toBe(5);
        expect(crossedMilestone([5, 10], 4, 11)).toBe(10);
        expect(crossedMilestone([5, 10], 5, 6)).toBeNull();
    });
});

describe("leaderboard", () => {
    const rows = [
        { id: "91111@c.us", name: "A", count: 3 },
        { id: "92222@c.us", name: "B", count: 7 },
        { id: "93333@c.us", count: 0 },
    ];
    test("sorted, zero counts hidden, mentions included", () => {
        const { text, mentions } = leaderboardText(cfg, "Fans", rows);
        expect(text.split("\n")[0]).toBe("🏆 Top inviters — Fans");
        expect(text).toContain("🥇 @92222 (B) — *7*");
        expect(text).not.toContain("93333");
        expect(mentions).toEqual(["92222@c.us", "91111@c.us"]);
    });
    test("empty board", () => {
        expect(leaderboardText(cfg, "Fans", []).text).toContain("No invites yet");
    });
    test("my invites rank", () => {
        expect(myInvitesText(rows, "91111@c.us")).toContain("rank #2 of 2");
        expect(myInvitesText(rows, "99999@c.us")).toContain("haven't added anyone");
    });
});

describe("config & commands", () => {
    test("defaults, commands lowercased, milestones sorted/unique", () => {
        expect(normalizeInviteConfig(null)).toEqual(DEFAULT_INVITE_CONFIG);
        const c = normalizeInviteConfig({ leaderboard_command: " !TOP ", milestones: { counts: [10, 5, 5, -1] } });
        expect(c.leaderboard_command).toBe("!top");
        expect(c.milestones.counts).toEqual([5, 10]);
    });
    test("matchesCommand", () => {
        expect(matchesCommand("!Invites", "!invites")).toBe(true);
        expect(matchesCommand("!invites please", "!invites")).toBe(true);
        expect(matchesCommand("!myinvites", "!invites")).toBe(false);
    });
    test("appliesTo: empty = all groups", () => {
        expect(appliesTo(cfg, "x@g.us")).toBe(true);
        expect(appliesTo({ ...cfg, groups: [{ id: "y@g.us", name: "" }] }, "x@g.us")).toBe(false);
    });
    test("auto-post: right day and time, once", () => {
        const c = { ...cfg, auto_post: { enabled: true, day: "sun" as const, time: "20:00", timezone: "Asia/Kolkata" } };
        const sun2000 = zonedNow(new Date("2026-10-18T14:30:00Z"), "Asia/Kolkata");
        expect(isAutoPostDue(c, sun2000, undefined)).toBe(true);
        expect(isAutoPostDue(c, sun2000, "2026-10-18")).toBe(false);
        expect(isAutoPostDue(c, zonedNow(new Date("2026-10-17T14:30:00Z"), "Asia/Kolkata"), undefined)).toBe(false);
    });
});
