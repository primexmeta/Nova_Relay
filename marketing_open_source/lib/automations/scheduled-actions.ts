// Mirror of apps/worker/src/automations/scheduled-actions/config.ts + worker responses.

import type { Weekday } from "./invite-tracker"

export type Repeat = "once" | "daily" | "weekly" | "monthly"

export type Schedule = {
    repeat: Repeat
    time: string
    date: string
    days: Weekday[]
    day_of_month: number
}

export type ScheduledItem = {
    id: string
    name: string
    enabled: boolean
    message: string
    numbers: string[]
    groups: Array<{ id: string; name: string }>
    schedule: Schedule
}

export type ScheduledActionsConfig = {
    timezone: string
    gap_seconds: number
    items: ScheduledItem[]
}

export const MAX_ITEMS = 50
export const MAX_RECIPIENTS = 200

export const DEFAULT_SCHEDULED_CONFIG: ScheduledActionsConfig = { timezone: "Asia/Kolkata", gap_seconds: 5, items: [] }

export function withScheduledDefaults(raw: unknown): ScheduledActionsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ScheduledActionsConfig>
    return { ...DEFAULT_SCHEDULED_CONFIG, ...r, items: Array.isArray(r.items) ? r.items : [] }
}

export function newScheduledItem(): ScheduledItem {
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    return {
        id: Math.random().toString(36).slice(2, 10),
        name: "",
        enabled: true,
        message: "",
        numbers: [],
        groups: [],
        schedule: { repeat: "once", time: "09:00", date: tomorrow, days: ["mon"], day_of_month: 1 },
    }
}

export type LastRun = { slot: string; at: number; sent: number; failed: number; status: "sending" | "done" }

export type ItemPreview = {
    id: string
    recipients: number
    next_runs: string[]
    rendered: string
    last_run: LastRun | null
    warning?: string
}

export type ScheduledPreview = { timezone: string; items: ItemPreview[] }

export type SendNowResult = { sent: number; failed: number; errors: string[] }
