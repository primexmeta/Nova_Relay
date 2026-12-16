// Pure logic for Quiz / Poll / Daily Challenge — no WhatsApp or DB access.

import { mentionOf } from "../group-event";
import type { QuizQuestion } from "./config";

export const render = (template: string, vars: Record<string, string | number>): string =>
    template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

const dayNumber = (date: string) => Math.floor(Date.parse(date + "T00:00:00Z") / 86_400_000);

// ─── Daily challenge ─────────────────────────────────────────────────────────

/** One challenge per date, rotating through the list. */
export const challengeForDate = (challenges: string[], date: string): string | null => {
    if (!challenges.length) return null;
    const n = challenges.length;
    return challenges[((dayNumber(date) % n) + n) % n]!;
};

export interface StreakData {
    streak: number;
    best: number;
    total: number;
    last_date?: string;
    name?: string;
}

/**
 * Records a "done" for `today`. The streak continues when the previous done was on
 * the previous *challenge day* (so a Mon–Fri challenge doesn't break over the weekend).
 */
export const recordDone = (prev: StreakData | null, today: string, previousChallengeDay: string | null): { data: StreakData; counted: boolean } => {
    const base = prev ?? { streak: 0, best: 0, total: 0 };
    if (base.last_date === today) return { data: base, counted: false };
    const streak = base.last_date && base.last_date === previousChallengeDay ? base.streak + 1 : 1;
    return { data: { ...base, streak, best: Math.max(base.best, streak), total: base.total + 1, last_date: today }, counted: true };
};

/** Streak as shown today: still alive if done today or on the previous challenge day. */
export const liveStreak = (d: StreakData, today: string, previousChallengeDay: string | null): number =>
    d.last_date === today || (d.last_date && d.last_date === previousChallengeDay) ? d.streak : 0;

// ─── Quiz ────────────────────────────────────────────────────────────────────

export const LETTERS = "ABCDEFGHIJKL";

/** Which question to ask for round number `round` (0-based). */
export const questionIndexFor = (count: number, order: "sequence" | "random", round: number, rand: (n: number) => number): number =>
    count <= 0 ? -1 : order === "random" ? rand(count) : round % count;

export const quizText = (q: QuizQuestion, minutes: number): string =>
    `🧠 *Quiz time!*\n\n${q.question}\n\n${q.options.map((o, i) => `*${LETTERS[i]})* ${o}`).join("\n")}\n\n_Reply with the letter (A, B…) within ${minutes} min_`;

export const quizPollTitle = (q: QuizQuestion) => `🧠 ${q.question}`.slice(0, 255);

/** "b", "B)", "2", or the exact option text → option index. */
export const parseAnswer = (body: string, options: string[]): number | null => {
    const t = body.trim();
    const letter = /^([a-l])\s*[).]?$/i.exec(t);
    if (letter) {
        const i = LETTERS.indexOf(letter[1]!.toUpperCase());
        return i < options.length ? i : null;
    }
    const n = /^(\d{1,2})\s*[).]?$/.exec(t);
    if (n) {
        const i = Number(n[1]) - 1;
        return i >= 0 && i < options.length ? i : null;
    }
    const i = options.findIndex((o) => o.trim().toLowerCase() === t.toLowerCase());
    return i >= 0 ? i : null;
};

export const quizRevealText = (q: QuizQuestion, correctIds: string[], answered: number): { text: string; mentions: string[] } => {
    const shown = correctIds.slice(0, 20);
    const lines = [
        `✅ *Answer:* ${LETTERS[q.correct]}) ${q.options[q.correct]}`,
        q.explanation ? `💡 ${q.explanation}` : "",
        "",
        correctIds.length
            ? `🏆 Correct (${correctIds.length}/${answered}): ${shown.map(mentionOf).join(", ")}${correctIds.length > shown.length ? " …" : ""}`
            : answered ? `Nobody got it right this time (${answered} answered) 😅` : "No answers this round.",
    ];
    return { text: lines.filter((l, i) => l || i === 2).join("\n").trim(), mentions: shown };
};

export interface ScoreData {
    points: number;
    correct: number;
    answered: number;
    name?: string;
}

// ─── Poll ────────────────────────────────────────────────────────────────────

/** Counts votes (each voter's latest selection) per option. */
export const tallyVotes = (options: string[], votes: number[][]): number[] => {
    const counts = options.map(() => 0);
    for (const sel of votes) for (const i of new Set(sel)) if (i >= 0 && i < counts.length) counts[i]!++;
    return counts;
};

export const pollResultsText = (question: string, options: string[], counts: number[], voters: number): string => {
    const max = Math.max(1, ...counts);
    const lines = options.map((o, i) => {
        const c = counts[i] ?? 0;
        const pct = voters ? Math.round((c / voters) * 100) : 0;
        const bar = "▓".repeat(Math.round((c / max) * 8)).padEnd(8, "░");
        return `${bar} ${o} — *${pct}%* (${c})`;
    });
    return `📊 *Poll results*\n${question}\n\n${lines.join("\n")}\n\n${voters} vote(s)`;
};

// ─── Leaderboards ────────────────────────────────────────────────────────────

export interface BoardRow { id: string; name?: string; value: number; detail?: string }

export const boardText = (title: string, rows: BoardRow[], unit: string, empty: string): { text: string; mentions: string[] } => {
    const top = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value).slice(0, 10);
    if (!top.length) return { text: `${title}\n\n${empty}`, mentions: [] };
    const medals = ["🥇", "🥈", "🥉"];
    return {
        text: `${title}\n\n${top.map((r, i) => `${medals[i] ?? `${i + 1}.`} ${mentionOf(r.id)}${r.name ? ` (${r.name})` : ""} — *${r.value}* ${unit}${r.detail ? ` · ${r.detail}` : ""}`).join("\n")}`,
        mentions: top.map((r) => r.id),
    };
};

export const matchesCommand = (body: string, command: string) => {
    const b = body.trim().toLowerCase();
    return !!command && (b === command || b.startsWith(command + " "));
};

export const startsWithKeyword = (body: string, keywords: string[]) => {
    const b = body.trim().toLowerCase();
    return keywords.some((k) => {
        const kw = k.trim().toLowerCase();
        return !!kw && (b === kw || b.startsWith(kw + " ") || b.startsWith(kw + "!"));
    });
};
