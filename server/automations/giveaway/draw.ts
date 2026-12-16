// Pure Giveaway logic — timing, entry matching and fair winner selection.

import { zonedToUtc } from "../lib/time";
import type { Giveaway } from "./config";

export type GiveawayStatus = "draft" | "scheduled" | "running" | "drawing" | "ended";

export interface GiveawayRun {
    start_announced?: boolean;
    /** group id → id of the start announcement in that group (what members must react to) */
    start_messages?: Record<string, string>;
    drawn_at?: number;
    winners?: Array<{ id: string; name?: string }>;
}

/**
 * The message part of a serialized id ("true_<chat>_<id>[_<participant>]" → "<chat>_<id>").
 * The id we got back when sending and the one a reaction points at can differ in the
 * trailing participant (phone vs "@lid" form), so compare without it.
 */
const messageCore = (serialized: string): string => {
    const parts = serialized.split("_");
    return parts.length >= 3 ? `${parts[1]}_${parts[2]}` : serialized;
};

/** Is `messageId` one of the giveaway's start announcements? */
export const isStartMessage = (run: GiveawayRun | null, messageId: string): boolean => {
    if (!run?.start_messages || !messageId) return false;
    const core = messageCore(messageId);
    return Object.values(run.start_messages).some((id) => id === messageId || messageCore(id) === core);
};

/** "❤️" and "❤" are the same reaction (the emoji variation selector is optional). */
const sameEmoji = (a: string, b: string) => a.replace(/\uFE0F/g, "") === b.replace(/\uFE0F/g, "");

/** Is this reaction on one of the giveaway's start messages, and does the emoji count? */
export const reactionCounts = (g: Pick<Giveaway, "require_reaction" | "reaction_emoji">, run: GiveawayRun | null, messageId: string, emoji: string): boolean => {
    if (!isStartMessage(run, messageId)) return false;
    if (!emoji) return false; // a removed reaction
    return !g.reaction_emoji || sameEmoji(g.reaction_emoji, emoji);
};

export interface EligibilityFacts {
    /** entrant → Invite Tracker count in the giveaway group they entered from */
    invites: Map<string, number>;
    /** entrants whose reaction on the start message is still there */
    reacted: Set<string>;
}

/** Entrants who still meet every requirement at draw time — fair when someone un-reacts or leaves. */
export const eligibleEntrants = (g: Pick<Giveaway, "min_invites" | "require_reaction">, entrants: string[], facts: EligibilityFacts): string[] =>
    entrants.filter((id) =>
        (g.min_invites <= 0 || (facts.invites.get(id) ?? 0) >= g.min_invites) &&
        (!g.require_reaction || facts.reacted.has(id)));

/** Start/end as UTC instants, or null if the dates are missing/invalid. */
export const windowOf = (g: Giveaway, timeZone: string): { start: Date; end: Date } | null => {
    if (!g.start_at || !g.end_at) return null;
    const [sd, st] = g.start_at.split("T") as [string, string];
    const [ed, et] = g.end_at.split("T") as [string, string];
    const start = zonedToUtc(sd, st, timeZone);
    const end = zonedToUtc(ed, et, timeZone);
    return end > start ? { start, end } : null;
};

export const statusOf = (g: Giveaway, timeZone: string, now: Date, run: GiveawayRun | null): GiveawayStatus => {
    if (run?.drawn_at) return "ended";
    const w = windowOf(g, timeZone);
    if (!w || !g.prize || g.groups.length === 0) return "draft";
    if (now < w.start) return "scheduled";
    if (now < w.end) return "running";
    return "drawing";
};

/** "#join" or "#join me in!" enters; "#joined" doesn't. */
export const isEntryMessage = (body: string, keyword: string): boolean => {
    const b = body.trim().toLowerCase();
    const k = keyword.trim().toLowerCase();
    return !!k && (b === k || b.startsWith(k + " ") || b.startsWith(k + "\n"));
};

/** Unbiased random int in [0, max) from the platform CSPRNG. */
const randomIndex = (max: number): number => {
    const limit = Math.floor(0x1_0000_0000 / max) * max;
    const buf = new Uint32Array(1);
    let x: number;
    do {
        crypto.getRandomValues(buf);
        x = buf[0]!;
    } while (x >= limit);
    return x % max;
};

/** Picks up to `count` distinct ids, never one from `exclude`. */
export const pickWinners = (entrants: string[], count: number, exclude: string[] = [], rand = randomIndex): string[] => {
    const pool = Array.from(new Set(entrants)).filter((id) => !exclude.includes(id));
    const picked: string[] = [];
    while (picked.length < count && pool.length) {
        const i = rand(pool.length);
        picked.push(pool.splice(i, 1)[0]!);
    }
    return picked;
};

export const render = (template: string, vars: Record<string, string | number>): string =>
    template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

export const formatLocal = (instant: Date, timeZone: string): string =>
    instant.toLocaleString("en-IN", { timeZone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
