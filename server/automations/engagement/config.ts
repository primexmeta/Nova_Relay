// Config contract for the "Quiz, Poll & Daily Challenge" card (automations.key = 'quiz_poll_challenge').
// One card, a list of group activities of three types. apps/web mirrors this in
// apps/web/lib/automations/engagement.ts.

import { isValidTimeZone } from "../lib/time";
import { normalizeSchedule, type Schedule } from "../lib/schedule";

export type ActivityType = "daily_challenge" | "quiz" | "poll";

interface ActivityBase {
    id: string;
    name: string;
    enabled: boolean;
    groups: Array<{ id: string; name: string }>;
    schedule: Schedule;
}

export interface DailyChallenge extends ActivityBase {
    type: "daily_challenge";
    /** rotated one per scheduled day */
    challenges: string[];
    intro: string;
    done_keywords: string[];
    ack: "react" | "reply" | "none";
    leaderboard_command: string;
}

export interface QuizQuestion {
    id: string;
    question: string;
    options: string[];
    /** index into options */
    correct: number;
    explanation: string;
}

export interface Quiz extends ActivityBase {
    type: "quiz";
    questions: QuizQuestion[];
    order: "sequence" | "random";
    /** poll = tap to answer; text = members type A/B/C or 1/2/3 */
    format: "poll" | "text";
    answer_minutes: number;
    points_per_correct: number;
    leaderboard_command: string;
}

export interface Poll extends ActivityBase {
    type: "poll";
    question: string;
    options: string[];
    allow_multiple: boolean;
    /** 0 = keep open, never post results */
    close_after_hours: number;
}

export type Activity = DailyChallenge | Quiz | Poll;

export interface EngagementConfig {
    timezone: string;
    items: Activity[];
}

export const MAX_ACTIVITIES = 30;
export const MAX_OPTIONS = 12;
export const MAX_OPTION_LENGTH = 100;

export const DEFAULT_ENGAGEMENT_CONFIG: EngagementConfig = { timezone: "Asia/Kolkata", items: [] };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : d;
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);
const options = (v: unknown) => Array.from(new Set(list(v).map((o) => o.slice(0, MAX_OPTION_LENGTH)))).slice(0, MAX_OPTIONS);
const command = (v: unknown, d: string) => str(v).trim().toLowerCase().slice(0, 40) || d;

export const normalizeEngagementConfig = (raw: unknown): EngagementConfig => {
    const r = obj(raw);
    const seen = new Set<string>();
    const items: Activity[] = [];
    for (const [i, rawItem] of (Array.isArray(r.items) ? r.items : []).slice(0, MAX_ACTIVITIES).entries()) {
        const a = obj(rawItem);
        let id = str(a.id).trim() || `activity${i + 1}`;
        while (seen.has(id)) id += "_";
        seen.add(id);
        const base = {
            id,
            enabled: bool(a.enabled, true),
            groups: Array.isArray(a.groups)
                ? a.groups.map(obj).filter((g) => str(g.id).endsWith("@g.us")).map((g) => ({ id: str(g.id), name: str(g.name) }))
                : [],
            schedule: normalizeSchedule(a.schedule, "daily"),
        };
        if (a.type === "quiz") {
            const questions = (Array.isArray(a.questions) ? a.questions : []).map(obj).map((q, qi): QuizQuestion => {
                const opts = options(q.options);
                return {
                    id: str(q.id) || `q${qi + 1}`,
                    question: str(q.question).trim(),
                    options: opts,
                    correct: num(q.correct, 0, 0, Math.max(0, opts.length - 1)),
                    explanation: str(q.explanation).trim(),
                };
            }).filter((q) => q.question && q.options.length >= 2);
            items.push({
                ...base, type: "quiz", name: str(a.name).trim() || `Quiz ${i + 1}`,
                questions,
                order: a.order === "random" ? "random" : "sequence",
                format: a.format === "text" ? "text" : "poll",
                answer_minutes: num(a.answer_minutes, 30, 1, 1440),
                points_per_correct: num(a.points_per_correct, 10, 1, 1000),
                leaderboard_command: command(a.leaderboard_command, "!quiz"),
            });
        } else if (a.type === "poll") {
            items.push({
                ...base, type: "poll", name: str(a.name).trim() || `Poll ${i + 1}`,
                question: str(a.question).trim().slice(0, 255),
                options: options(a.options),
                allow_multiple: bool(a.allow_multiple, false),
                close_after_hours: num(a.close_after_hours, 24, 0, 720),
            });
        } else {
            items.push({
                ...base, type: "daily_challenge", name: str(a.name).trim() || `Daily challenge ${i + 1}`,
                challenges: list(a.challenges),
                intro: str(a.intro, "🔥 *Daily Challenge — {{day}}*\n\n{{challenge}}\n\nReply *done* when you finish! 💪"),
                done_keywords: list(a.done_keywords).length ? list(a.done_keywords) : ["done", "completed", "✅"],
                ack: (["react", "reply", "none"] as const).includes(a.ack as "react") ? (a.ack as "react") : "react",
                leaderboard_command: command(a.leaderboard_command, "!streaks"),
            });
        }
    }
    return { timezone: isValidTimeZone(str(r.timezone)) ? str(r.timezone) : DEFAULT_ENGAGEMENT_CONFIG.timezone, items };
};
