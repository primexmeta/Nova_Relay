"use client"

import { Input } from "@/components/ui/input"
import type { Repeat, Schedule } from "@/lib/automations/scheduled-actions"
import type { Weekday } from "@/lib/automations/invite-tracker"
import { Field } from "./editor-ui"

const DAYS: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
const REPEATS: Array<{ v: Repeat; label: string }> = [
    { v: "once", label: "Once" }, { v: "daily", label: "Every day" }, { v: "weekly", label: "Weekly" }, { v: "monthly", label: "Monthly" },
]

export const repeatLabel = (r: Repeat) => REPEATS.find(x => x.v === r)?.label ?? r

/** Once / daily / weekly / monthly at a local time. */
export function SchedulePicker({ schedule: s, timezone, onChange }: {
    schedule: Schedule
    timezone: string
    onChange: (s: Schedule) => void
}) {
    const set = (patch: Partial<Schedule>) => onChange({ ...s, ...patch })
    return (
        <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
                {REPEATS.map(r => (
                    <button key={r.v} type="button" onClick={() => set({ repeat: r.v })}
                        className={`text-xs px-3 py-1.5 rounded-md border ${s.repeat === r.v ? "bg-teal-600 text-white border-teal-600" : "border-border/60 text-muted-foreground"}`}>
                        {r.label}
                    </button>
                ))}
            </div>
            <div className="flex flex-wrap items-end gap-3">
                {s.repeat === "once" && (
                    <Field label="Date">
                        <Input type="date" value={s.date} onChange={e => set({ date: e.target.value })} className="h-9 text-sm w-44" />
                    </Field>
                )}
                {s.repeat === "monthly" && (
                    <Field label="Day of month">
                        <Input type="number" min={1} max={31} value={s.day_of_month} onChange={e => set({ day_of_month: Number(e.target.value) })} className="h-9 text-sm w-28" />
                    </Field>
                )}
                <Field label={`Time (${timezone})`}>
                    <Input type="time" value={s.time} onChange={e => set({ time: e.target.value })} className="h-9 text-sm w-36" />
                </Field>
            </div>
            {s.repeat === "weekly" && (
                <div className="flex flex-wrap gap-1.5">
                    {DAYS.map(d => {
                        const on = s.days.includes(d)
                        return (
                            <button key={d} type="button" onClick={() => set({ days: on ? s.days.filter(x => x !== d) : [...s.days, d] })}
                                className={`text-xs capitalize w-11 py-1 rounded-md border ${on ? "bg-teal-600 text-white border-teal-600" : "border-border/60 text-muted-foreground"}`}>
                                {d}
                            </button>
                        )
                    })}
                </div>
            )}
            {s.repeat === "monthly" && s.day_of_month > 28 && (
                <p className="text-[11px] text-muted-foreground">In shorter months it runs on the last day.</p>
            )}
        </div>
    )
}
