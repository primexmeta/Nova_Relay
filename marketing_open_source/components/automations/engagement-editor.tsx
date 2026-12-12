"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Flame, Brain, BarChart3, Plus, Trash2, ChevronDown, ChevronRight, Copy, Send, Loader2, Globe, Users, CalendarClock, X, Check } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { postActivityNow, previewEngagement, saveEngagement } from "@/app/wa-automation-actions"
import {
    ACTIVITY_LABEL, MAX_ACTIVITIES, MAX_OPTIONS, newActivity, newQuestion,
    type Activity, type ActivityPreview, type ActivityType, type DailyChallenge, type EngagementConfig, type PollActivity, type Quiz,
} from "@/lib/automations/engagement"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { SchedulePicker, repeatLabel } from "./schedule-picker"
import { TagInput } from "./tag-input"

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]
const TYPE_ICON = { daily_challenge: Flame, quiz: Brain, poll: BarChart3 }
const TYPE_TINT = { daily_challenge: "bg-orange-500/10 text-orange-600", quiz: "bg-violet-500/10 text-violet-600", poll: "bg-sky-500/10 text-sky-600" }
const LETTERS = "ABCDEFGHIJKL"

const fmt = (iso: string, tz: string) =>
    new Date(iso).toLocaleString("en-IN", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

type Props = { initialConfig: EngagementConfig; initialEnabled: boolean; initialChannel: AutomationChannel; status: WorkerStatus }

export function EngagementEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const [previews, setPreviews] = useState<Record<string, ActivityPreview>>({})
    const [audience, setAudience] = useState<number | undefined>(undefined)
    const [previewError, setPreviewError] = useState<string | null>(null)
    const [openId, setOpenId] = useState<string | null>(initialConfig.items[0]?.id ?? null)
    const [refresh, setRefresh] = useState(0)
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const update = (id: string, next: Activity) => setConfig(c => ({ ...c, items: c.items.map(a => (a.id === id ? next : a)) }))

    useEffect(() => {
        const t = setTimeout(async () => {
            const res = await previewEngagement(config, channel)
            if ("error" in res) { setPreviewError(res.error); return }
            setPreviewError(null)
            setAudience(res.audience)
            setPreviews(Object.fromEntries(res.items.map(p => [p.id, p])))
        }, 500)
        return () => clearTimeout(t)
    }, [config, channel, refresh])

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveEngagement(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Activities ${nextEnabled ? `enabled on ${nextChannel === "meta" ? "Meta API" : "WhatsApp Web"}` : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function add(type: ActivityType, copyOf?: Activity) {
        const a = copyOf ? { ...structuredClone(copyOf), id: newActivity(type).id, name: `${copyOf.name || ACTIVITY_LABEL[type]} (copy)` } : newActivity(type)
        setConfig(c => ({ ...c, items: [...c.items, a] }))
        setOpenId(a.id)
    }

    const full = config.items.length >= MAX_ACTIVITIES

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="quiz_poll_challenge"
                title="Quiz, Poll & Daily Challenge"
                subtitle="Scheduled group activities with streaks, points and results"
                status={status}
                enabled={enabled}
                channel={channel}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            {channel === "meta" && (
                <div className="text-[11px] text-sky-800 bg-sky-50 border border-sky-200 rounded-md px-3 py-2 space-y-0.5">
                    <p><span className="font-semibold">Meta API mode:</span> there are no groups. Every activity is posted 1:1 to each contact who messaged your business number in the last 24 hours (Meta only allows free-form messages inside that window). Quizzes and polls arrive as tap buttons / lists; streaks and points are shared across all contacts.</p>
                    {audience !== undefined && <p>Contacts reachable right now: <span className="font-semibold">{audience}</span></p>}
                </div>
            )}

            <Section icon={Globe} tint="bg-teal-500/10 text-teal-600" title="Timezone" subtitle="All activity times are in this timezone">
                <Select value={config.timezone} onValueChange={v => setConfig(c => ({ ...c, timezone: v }))}>
                    <SelectTrigger className="h-9 text-sm w-60"><SelectValue /></SelectTrigger>
                    <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
                {previewError && <p className="text-[11px] text-rose-600">Worker unreachable — live data unavailable ({previewError})</p>}
                {!enabled && config.items.length > 0 && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">Automation is off — nothing is posted until you turn it on.</p>
                )}
            </Section>

            {config.items.length === 0 && (
                <div className="bg-card rounded-xl border border-dashed border-border p-10 text-center space-y-2">
                    <Flame className="h-8 w-8 mx-auto text-muted-foreground" />
                    <p className="text-sm font-medium">No activities yet</p>
                    <p className="text-xs text-muted-foreground">Add a daily challenge, a quiz or a poll below.</p>
                </div>
            )}

            {config.items.map(a => (
                <ActivityCard
                    key={a.id}
                    a={a}
                    config={config}
                    channel={channel}
                    preview={previews[a.id]}
                    open={openId === a.id}
                    onToggleOpen={() => setOpenId(o => (o === a.id ? null : a.id))}
                    onChange={next => update(a.id, next)}
                    onDuplicate={() => add(a.type, a)}
                    onRemove={() => {
                        if (!confirm(`Delete "${a.name || ACTIVITY_LABEL[a.type]}"?`)) return
                        setConfig(c => ({ ...c, items: c.items.filter(x => x.id !== a.id) }))
                    }}
                    onPosted={() => setRefresh(n => n + 1)}
                />
            ))}

            <div className="grid gap-2 sm:grid-cols-3">
                {(["daily_challenge", "quiz", "poll"] as const).map(t => {
                    const Icon = TYPE_ICON[t]
                    return (
                        <button key={t} type="button" onClick={() => add(t)} disabled={full}
                            className="inline-flex items-center justify-center gap-2 text-sm font-medium rounded-xl border border-dashed border-border py-3 bg-card text-muted-foreground hover:text-violet-700 hover:border-violet-300 disabled:opacity-50">
                            <Plus className="h-4 w-4" /><Icon className="h-4 w-4" />{ACTIVITY_LABEL[t]}
                        </button>
                    )
                })}
            </div>
        </div>
    )
}

function ActivityCard({ a, config, channel, preview, open, onToggleOpen, onChange, onDuplicate, onRemove, onPosted }: {
    a: Activity
    config: EngagementConfig
    channel: AutomationChannel
    preview?: ActivityPreview
    open: boolean
    onToggleOpen: () => void
    onChange: (a: Activity) => void
    onDuplicate: () => void
    onRemove: () => void
    onPosted: () => void
}) {
    const [posting, startPosting] = useTransition()
    const Icon = TYPE_ICON[a.type]

    const meta = channel === "meta"

    function postNow() {
        const where = meta ? "to every contact who messaged in the last 24 hours" : `in ${a.groups.length} group(s)`
        if (!confirm(`Post "${a.name || ACTIVITY_LABEL[a.type]}" now ${where}? This really posts on WhatsApp.`)) return
        startPosting(async () => {
            const res = await postActivityNow(config, a.id, channel)
            if ("error" in res) toast.error(res.error)
            else toast.success(meta ? "Posted to recent contacts" : `Posted in ${res.posted} group(s)`)
            onPosted()
        })
    }

    return (
        <div className={`bg-card rounded-xl border ${open ? "border-violet-300" : "border-border/60"}`}>
            <div className="flex items-center gap-2 p-3">
                <button type="button" onClick={onToggleOpen} className="p-1 text-muted-foreground" aria-label={open ? "Collapse" : "Expand"}>
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${TYPE_TINT[a.type]}`}><Icon className="h-4 w-4" /></div>
                <button type="button" onClick={onToggleOpen} className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-semibold truncate">{a.name || `Untitled ${ACTIVITY_LABEL[a.type].toLowerCase()}`}</p>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {ACTIVITY_LABEL[a.type]} · {repeatLabel(a.schedule.repeat)} at {a.schedule.time} · {meta ? "recent contacts (Meta API)" : `${a.groups.length} group(s)`}
                        {preview?.warning ? <span className="text-amber-700"> · {preview.warning}</span>
                            : preview?.next_runs[0] ? <> · next {fmt(preview.next_runs[0], config.timezone)}</> : null}
                    </p>
                </button>
                <Switch checked={a.enabled} onCheckedChange={v => onChange({ ...a, enabled: v })} aria-label="Enable this activity" />
            </div>

            {open && (
                <div className="border-t border-border/60 p-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="space-y-4 min-w-0">
                        <Field label="Name (only you see this)">
                            <Input value={a.name} onChange={e => onChange({ ...a, name: e.target.value })} placeholder={`e.g. ${a.type === "quiz" ? "Friday GK quiz" : a.type === "poll" ? "Next event poll" : "30-day fitness challenge"}`} className="h-9 text-sm" />
                        </Field>
                        {meta ? (
                            <div className="space-y-1">
                                <p className="text-xs font-medium inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Audience</p>
                                <p className="text-[11px] text-muted-foreground">Every contact who messaged your Meta number in the last 24 hours. Group selection applies to WhatsApp Web only.</p>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <p className="text-xs font-medium inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Groups</p>
                                <GroupPicker value={a.groups} onChange={groups => onChange({ ...a, groups })} />
                            </div>
                        )}
                        <div className="space-y-2">
                            <p className="text-xs font-medium inline-flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" />When to post</p>
                            <SchedulePicker schedule={a.schedule} timezone={config.timezone} onChange={schedule => onChange({ ...a, schedule })} />
                        </div>

                        {a.type === "daily_challenge" && <ChallengeFields a={a} onChange={onChange} />}
                        {a.type === "quiz" && <QuizFields a={a} onChange={onChange} />}
                        {a.type === "poll" && <PollFields a={a} onChange={onChange} />}

                        <div className="flex flex-wrap gap-1">
                            <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted">
                                <Copy className="h-3.5 w-3.5" />Duplicate
                            </button>
                            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-600 px-2 py-1 rounded-md hover:bg-muted">
                                <Trash2 className="h-3.5 w-3.5" />Delete
                            </button>
                        </div>
                    </div>

                    <div className="space-y-3">
                        {preview?.next_runs.length ? (
                            <div className="rounded-lg border border-border/60 p-3 space-y-1">
                                <p className="text-xs font-semibold">Next posts</p>
                                {preview.next_runs.map(r => <p key={r} className="text-xs text-muted-foreground">{fmt(r, config.timezone)}</p>)}
                            </div>
                        ) : null}
                        {preview?.sample && (
                            <div className="rounded-lg bg-[#ECE5DD] p-2.5">
                                <p className="text-[10px] text-gray-500 mb-1">{meta ? "What each contact sees" : "What the group sees"}</p>
                                <div className="bg-white rounded-lg rounded-tl-none px-2.5 py-1.5 shadow-sm">
                                    <p className="text-[12px] whitespace-pre-wrap leading-snug text-gray-800">{preview.sample}</p>
                                </div>
                            </div>
                        )}
                        {preview?.boards.map(b => (
                            <div key={b.group_id} className="rounded-lg border border-border/60 p-3 space-y-1.5">
                                <p className="text-xs font-semibold truncate">{b.group_name || b.group_id} · <span className="font-normal text-muted-foreground">{b.title}</span></p>
                                {b.rows.length === 0 ? <p className="text-[11px] text-muted-foreground">Nothing yet</p> : b.rows.map((r, i) => (
                                    <div key={r.id} className="flex items-center justify-between text-xs">
                                        <span className="truncate">{a.type === "poll" ? r.name : `${["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} ${r.name || `+${r.id.split("@")[0]}`}`}</span>
                                        <span className="font-semibold">{r.value}</span>
                                    </div>
                                ))}
                            </div>
                        ))}
                        <button type="button" onClick={postNow} disabled={posting || (!meta && !a.groups.length)}
                            className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-md border border-[#25D366] text-[#128C7E] hover:bg-[#25D366]/10 disabled:opacity-50">
                            {posting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Post now (test)
                        </button>
                        <p className="text-[10px] text-muted-foreground text-center">Uses the form as it is now, even unsaved.</p>
                    </div>
                </div>
            )}
        </div>
    )
}

// ─── per-type fields ─────────────────────────────────────────────────────────

function ChallengeFields({ a, onChange }: { a: DailyChallenge; onChange: (a: Activity) => void }) {
    return (
        <div className="space-y-4">
            <Field label="Challenges — one per line, a different one each day">
                <Textarea value={a.challenges.join("\n")} onChange={e => onChange({ ...a, challenges: e.target.value.split("\n") })} rows={5} className="text-sm rounded-lg" />
            </Field>
            <Field label="Post text">
                <Textarea value={a.intro} onChange={e => onChange({ ...a, intro: e.target.value })} rows={4} className="text-sm rounded-lg" />
            </Field>
            <p className="text-[11px] text-muted-foreground -mt-2">{"{{challenge}}"} · {"{{day}}"} · {"{{date}}"}</p>
            <Field label="Words that count as done">
                <TagInput value={a.done_keywords} onChange={v => onChange({ ...a, done_keywords: v })} placeholder="e.g. done" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="When someone is done">
                    <div className="flex flex-wrap gap-1.5">
                        {([["react", "React 🔥"], ["reply", "Reply with streak"], ["none", "Nothing"]] as const).map(([v, label]) => (
                            <button key={v} type="button" onClick={() => onChange({ ...a, ack: v })}
                                className={`text-xs px-3 py-1.5 rounded-md border ${a.ack === v ? "bg-violet-600 text-white border-violet-600" : "border-border/60 text-muted-foreground"}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </Field>
                <Field label="Leaderboard command">
                    <Input value={a.leaderboard_command} onChange={e => onChange({ ...a, leaderboard_command: e.target.value })} className="h-9 text-sm font-mono" />
                </Field>
            </div>
            <p className="text-[11px] text-muted-foreground">A streak continues when someone completes every scheduled challenge day — days without a challenge don&apos;t break it.</p>
        </div>
    )
}

function QuizFields({ a, onChange }: { a: Quiz; onChange: (a: Activity) => void }) {
    const setQ = (i: number, patch: Partial<Quiz["questions"][number]>) =>
        onChange({ ...a, questions: a.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) })

    return (
        <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
                <Field label="How members answer">
                    <div className="flex gap-1.5">
                        {([["poll", "Tap a poll"], ["text", "Type A / B / C"]] as const).map(([v, label]) => (
                            <button key={v} type="button" onClick={() => onChange({ ...a, format: v })}
                                className={`text-xs px-3 py-1.5 rounded-md border ${a.format === v ? "bg-violet-600 text-white border-violet-600" : "border-border/60 text-muted-foreground"}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </Field>
                <Field label="Question order">
                    <div className="flex gap-1.5">
                        {([["sequence", "In order"], ["random", "Random"]] as const).map(([v, label]) => (
                            <button key={v} type="button" onClick={() => onChange({ ...a, order: v })}
                                className={`text-xs px-3 py-1.5 rounded-md border ${a.order === v ? "bg-violet-600 text-white border-violet-600" : "border-border/60 text-muted-foreground"}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Answer time (minutes)">
                    <Input type="number" min={1} max={1440} value={a.answer_minutes} onChange={e => onChange({ ...a, answer_minutes: Number(e.target.value) })} className="h-9 text-sm" />
                </Field>
                <Field label="Points per correct">
                    <Input type="number" min={1} value={a.points_per_correct} onChange={e => onChange({ ...a, points_per_correct: Number(e.target.value) })} className="h-9 text-sm" />
                </Field>
                <Field label="Leaderboard command">
                    <Input value={a.leaderboard_command} onChange={e => onChange({ ...a, leaderboard_command: e.target.value })} className="h-9 text-sm font-mono" />
                </Field>
            </div>
            <p className="text-[11px] text-muted-foreground -mt-2">Each scheduled post asks the next question. When the time is up the answer, explanation and correct members are posted. First answer counts.</p>

            <div className="space-y-3">
                <p className="text-xs font-medium">Questions ({a.questions.length})</p>
                {a.questions.map((q, i) => (
                    <div key={q.id} className="rounded-lg border border-border/60 border-l-4 border-l-violet-300 p-3 space-y-2">
                        <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-muted-foreground w-5">{i + 1}</span>
                            <Input value={q.question} maxLength={250} onChange={e => setQ(i, { question: e.target.value })} placeholder="Question" className="h-8 text-sm flex-1" />
                            <button type="button" onClick={() => onChange({ ...a, questions: a.questions.filter((_, j) => j !== i) })} className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Delete question">
                                <Trash2 className="h-3.5 w-3.5" />
                            </button>
                        </div>
                        <div className="pl-7 space-y-1.5">
                            {q.options.map((o, oi) => (
                                <div key={oi} className="flex items-center gap-1.5">
                                    <button type="button" onClick={() => setQ(i, { correct: oi })} title="Mark as correct answer"
                                        className={`h-6 w-6 shrink-0 rounded-full border text-[10px] font-semibold flex items-center justify-center ${q.correct === oi ? "bg-emerald-500 border-emerald-500 text-white" : "border-border text-muted-foreground"}`}>
                                        {q.correct === oi ? <Check className="h-3 w-3" /> : LETTERS[oi]}
                                    </button>
                                    <Input value={o} maxLength={100} onChange={e => setQ(i, { options: q.options.map((x, k) => (k === oi ? e.target.value : x)) })} placeholder={`Option ${LETTERS[oi]}`} className="h-8 text-sm" />
                                    {q.options.length > 2 && (
                                        <button type="button" onClick={() => setQ(i, { options: q.options.filter((_, k) => k !== oi), correct: q.correct === oi ? 0 : q.correct > oi ? q.correct - 1 : q.correct })}
                                            className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Remove option">
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    )}
                                </div>
                            ))}
                            {q.options.length < MAX_OPTIONS && (
                                <button type="button" onClick={() => setQ(i, { options: [...q.options, ""] })} className="text-[11px] text-violet-600 inline-flex items-center gap-1">
                                    <Plus className="h-3 w-3" />Add option
                                </button>
                            )}
                            <Input value={q.explanation} onChange={e => setQ(i, { explanation: e.target.value })} placeholder="Explanation shown with the answer (optional)" className="h-8 text-xs" />
                            <p className="text-[10px] text-muted-foreground">Tap a letter to mark the correct answer (green).</p>
                        </div>
                    </div>
                ))}
                <button type="button" onClick={() => onChange({ ...a, questions: [...a.questions, newQuestion()] })}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium rounded-lg border border-dashed border-border py-2 text-muted-foreground hover:text-violet-700 hover:border-violet-300">
                    <Plus className="h-3.5 w-3.5" />Add question
                </button>
            </div>
        </div>
    )
}

function PollFields({ a, onChange }: { a: PollActivity; onChange: (a: Activity) => void }) {
    return (
        <div className="space-y-4">
            <Field label="Poll question">
                <Input value={a.question} maxLength={255} onChange={e => onChange({ ...a, question: e.target.value })} placeholder="e.g. Which day suits you for the next meetup?" className="h-9 text-sm" />
            </Field>
            <div className="space-y-1.5">
                <p className="text-xs text-muted-foreground">Options</p>
                {a.options.map((o, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                        <span className="h-4 w-4 rounded-full border-2 border-gray-300 shrink-0" />
                        <Input value={o} maxLength={100} onChange={e => onChange({ ...a, options: a.options.map((x, k) => (k === i ? e.target.value : x)) })} placeholder={`Option ${i + 1}`} className="h-8 text-sm" />
                        {a.options.length > 2 && (
                            <button type="button" onClick={() => onChange({ ...a, options: a.options.filter((_, k) => k !== i) })} className="p-1 text-muted-foreground hover:text-rose-600" aria-label="Remove option">
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                    </div>
                ))}
                {a.options.length < MAX_OPTIONS && (
                    <button type="button" onClick={() => onChange({ ...a, options: [...a.options, ""] })} className="text-[11px] text-violet-600 inline-flex items-center gap-1">
                        <Plus className="h-3 w-3" />Add option
                    </button>
                )}
            </div>
            <ToggleRow label="Allow multiple answers" checked={a.allow_multiple} onChange={v => onChange({ ...a, allow_multiple: v })} />
            <Field label="Post results after (hours, 0 = never)">
                <Input type="number" min={0} max={720} value={a.close_after_hours} onChange={e => onChange({ ...a, close_after_hours: Number(e.target.value) })} className="h-9 text-sm w-32" />
            </Field>
        </div>
    )
}
