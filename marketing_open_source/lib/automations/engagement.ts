// Mirror of apps/worker/src/automations/engagement/config.ts + worker responses.

import type { Schedule } from "./scheduled-actions"

export type ActivityType = "daily_challenge" | "quiz" | "poll"

type ActivityBase = {
    id: string
    name: string
    enabled: boolean
    groups: Array<{ id: string; name: string }>
    schedule: Schedule
}

export type DailyChallenge = ActivityBase & {
    type: "daily_challenge"
    challenges: string[]
    intro: string
    done_keywords: string[]
    ack: "react" | "reply" | "none"
    leaderboard_command: string
}

export type QuizQuestion = { id: string; question: string; options: string[]; correct: number; explanation: string }

export type Quiz = ActivityBase & {
    type: "quiz"
    questions: QuizQuestion[]
    order: "sequence" | "random"
    format: "poll" | "text"
    answer_minutes: number
    points_per_correct: number
    leaderboard_command: string
}

export type PollActivity = ActivityBase & {
    type: "poll"
    question: string
    options: string[]
    allow_multiple: boolean
    close_after_hours: number
}

export type Activity = DailyChallenge | Quiz | PollActivity

export type EngagementConfig = { timezone: string; items: Activity[] }

export const MAX_ACTIVITIES = 30
export const MAX_OPTIONS = 12

export function withEngagementDefaults(raw: unknown): EngagementConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<EngagementConfig>
    return { timezone: r.timezone || "Asia/Kolkata", items: Array.isArray(r.items) ? r.items : [] }
}

const uid = () => Math.random().toString(36).slice(2, 10)
const daily = (time: string): Schedule => ({ repeat: "daily", time, date: "", days: ["mon"], day_of_month: 1 })

export function newActivity(type: ActivityType): Activity {
    const base = { id: uid(), name: "", enabled: true, groups: [] }
    if (type === "quiz") {
        return {
            ...base, type, schedule: daily("19:00"),
            questions: [newQuestion()], order: "sequence", format: "poll",
            answer_minutes: 30, points_per_correct: 10, leaderboard_command: "!quiz",
        }
    }
    if (type === "poll") {
        return { ...base, type, schedule: { ...daily("10:00"), repeat: "once", date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10) },
            question: "", options: ["", ""], allow_multiple: false, close_after_hours: 24 }
    }
    return {
        ...base, type, schedule: daily("08:00"),
        challenges: ["Drink 8 glasses of water today 💧", "Walk 5,000 steps 🚶", "Read 10 pages of a book 📖"],
        intro: "🔥 *Daily Challenge — {{day}}*\n\n{{challenge}}\n\nReply *done* when you finish! 💪",
        done_keywords: ["done", "completed", "✅"], ack: "react", leaderboard_command: "!streaks",
    }
}

export const newQuestion = (): QuizQuestion => ({ id: uid(), question: "", options: ["", ""], correct: 0, explanation: "" })

export const ACTIVITY_LABEL: Record<ActivityType, string> = { daily_challenge: "Daily challenge", quiz: "Quiz", poll: "Poll" }

export type BoardRow = { id: string; name?: string; value: number; detail?: string }

export type ActivityPreview = {
    id: string
    next_runs: string[]
    sample: string
    warning?: string
    boards: Array<{ group_id: string; group_name: string; title: string; rows: BoardRow[] }>
}

/** Response of the worker POST /v1/automations/engagement/preview */
export type EngagementPreview = {
    items: ActivityPreview[]
    channel: "web" | "meta"
    /** Meta only: contacts inside the 24h window right now */
    audience?: number
}
