"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Users, Terminal, MessageSquareText, PartyPopper, CalendarClock, Trophy, RefreshCw, RotateCcw, Loader2, Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getInviteLeaderboards, previewInviteMessages, resetInviteGroup, saveInviteTracker } from "@/app/wa-automation-actions"
import type { GroupLeaderboard, InvitePreview, InviteTrackerConfig, Weekday } from "@/lib/automations/invite-tracker"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { confirmAction } from "@/components/confirm-dialog"

const DAYS: Array<{ v: Weekday; label: string }> = [
    { v: "mon", label: "Monday" }, { v: "tue", label: "Tuesday" }, { v: "wed", label: "Wednesday" }, { v: "thu", label: "Thursday" },
    { v: "fri", label: "Friday" }, { v: "sat", label: "Saturday" }, { v: "sun", label: "Sunday" },
]
const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

type Props = { initialConfig: InviteTrackerConfig; initialEnabled: boolean; status: WorkerStatus }

export function InviteTrackerEditor({ initialConfig, initialEnabled, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const [milestoneDraft, setMilestoneDraft] = useState("")
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const set = <K extends keyof InviteTrackerConfig>(k: K, v: InviteTrackerConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const patch = <K extends "thank_inviter" | "milestones" | "auto_post">(k: K, v: Partial<InviteTrackerConfig[K]>) =>
        setConfig(c => ({ ...c, [k]: { ...c[k], ...v } }))

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveInviteTracker(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Invite Tracker ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function addMilestone() {
        const n = Math.round(Number(milestoneDraft))
        if (n > 0 && !config.milestones.counts.includes(n)) patch("milestones", { counts: [...config.milestones.counts, n].sort((a, b) => a - b) })
        setMilestoneDraft("")
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="invite_tracker"
                title="Invite Tracker"
                subtitle="Counts how many members each person adds to your groups"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <Tabs defaultValue="tracking" className="min-w-0">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="tracking" className="text-xs gap-1"><Users className="h-3.5 w-3.5" />Tracking</TabsTrigger>
                        <TabsTrigger value="messages" className="text-xs gap-1"><MessageSquareText className="h-3.5 w-3.5" />Messages</TabsTrigger>
                    </TabsList>

                    <TabsContent value="tracking" className="mt-4 space-y-4">
                        <Section icon={Users} tint="bg-emerald-500/10 text-emerald-600" title="Groups" subtitle="Which groups to track. Leave empty to track every group this number is in.">
                            <GroupPicker value={config.groups} onChange={g => set("groups", g)} emptyLabel="All groups" />
                        </Section>

                        <Section icon={Users} tint="bg-emerald-500/10 text-emerald-600" title="Counting rules">
                            <ToggleRow label="Remove the point when an invited member leaves" hint="Keeps counts honest — leaving or being removed takes it back"
                                checked={config.subtract_on_leave} onChange={v => set("subtract_on_leave", v)} />
                            <ToggleRow label="Count members added by this WhatsApp number" hint="Usually off — your own adds aren't a member's invite"
                                checked={config.count_bot_adds} onChange={v => set("count_bot_adds", v)} />
                            <p className="text-[11px] text-muted-foreground">
                                Only members <b>added</b> by someone are counted. WhatsApp doesn&apos;t tell which invite link a person used, so link joins can&apos;t be credited.
                                A member who leaves and is added again is counted once.
                            </p>
                        </Section>

                        <Section icon={Terminal} tint="bg-slate-500/10 text-slate-700" title="Group commands" subtitle="Anyone in the group can send these">
                            <div className="grid gap-3 sm:grid-cols-3">
                                <Field label="Leaderboard">
                                    <Input value={config.leaderboard_command} onChange={e => set("leaderboard_command", e.target.value)} className="h-9 text-sm font-mono" />
                                </Field>
                                <Field label="My count & rank">
                                    <Input value={config.my_invites_command} onChange={e => set("my_invites_command", e.target.value)} className="h-9 text-sm font-mono" />
                                </Field>
                                <Field label="Leaderboard size">
                                    <Input type="number" min={1} max={50} value={config.top_n} onChange={e => set("top_n", Number(e.target.value))} className="h-9 text-sm" />
                                </Field>
                            </div>
                        </Section>

                        <Section icon={CalendarClock} tint="bg-teal-500/10 text-teal-600" title="Weekly leaderboard post" subtitle="Post the leaderboard in each tracked group automatically">
                            <ToggleRow label="Auto-post every week" checked={config.auto_post.enabled} onChange={v => patch("auto_post", { enabled: v })} />
                            {config.auto_post.enabled && (
                                <div className="grid gap-3 sm:grid-cols-3">
                                    <Field label="Day">
                                        <Select value={config.auto_post.day} onValueChange={v => patch("auto_post", { day: v as Weekday })}>
                                            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                            <SelectContent>{DAYS.map(d => <SelectItem key={d.v} value={d.v}>{d.label}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </Field>
                                    <Field label="Time">
                                        <Input type="time" value={config.auto_post.time} onChange={e => patch("auto_post", { time: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                    <Field label="Timezone">
                                        <Select value={config.auto_post.timezone} onValueChange={v => patch("auto_post", { timezone: v })}>
                                            <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                            <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                                        </Select>
                                    </Field>
                                </div>
                            )}
                        </Section>
                    </TabsContent>

                    <TabsContent value="messages" className="mt-4 space-y-4">
                        <Section icon={Trophy} tint="bg-amber-500/10 text-amber-600" title="Leaderboard title" subtitle="{{group}} = group name">
                            <Input value={config.leaderboard_title} onChange={e => set("leaderboard_title", e.target.value)} className="h-9 text-sm" />
                        </Section>

                        <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Thank the inviter" subtitle="Sent in the group every time someone adds members">
                            <ToggleRow label="Send a thank-you message" checked={config.thank_inviter.enabled} onChange={v => patch("thank_inviter", { enabled: v })} />
                            {config.thank_inviter.enabled && (
                                <>
                                    <Textarea value={config.thank_inviter.message} onChange={e => patch("thank_inviter", { message: e.target.value })} rows={2} className="text-sm rounded-lg" />
                                    <p className="text-[11px] text-muted-foreground">{"{{inviter}}"} mention · {"{{added}}"} added now · {"{{total}}"} total · {"{{group}}"}</p>
                                </>
                            )}
                        </Section>

                        <Section icon={PartyPopper} tint="bg-pink-500/10 text-pink-600" title="Milestones" subtitle="Celebrate when someone reaches an invite count">
                            <ToggleRow label="Announce milestones" checked={config.milestones.enabled} onChange={v => patch("milestones", { enabled: v })} />
                            {config.milestones.enabled && (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {config.milestones.counts.map(n => (
                                            <span key={n} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border bg-pink-50 text-pink-700 border-pink-200">
                                                {n}
                                                <button type="button" onClick={() => patch("milestones", { counts: config.milestones.counts.filter(x => x !== n) })} aria-label={`Remove ${n}`}>
                                                    <X className="h-3 w-3" />
                                                </button>
                                            </span>
                                        ))}
                                        <Input type="number" min={1} value={milestoneDraft} onChange={e => setMilestoneDraft(e.target.value)}
                                            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addMilestone() } }}
                                            placeholder="e.g. 200" className="h-7 w-24 text-xs" />
                                        <button type="button" onClick={addMilestone} className="p-1 text-muted-foreground hover:text-foreground" aria-label="Add milestone">
                                            <Plus className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                    <Textarea value={config.milestones.message} onChange={e => patch("milestones", { message: e.target.value })} rows={2} className="text-sm rounded-lg" />
                                </div>
                            )}
                        </Section>
                    </TabsContent>
                </Tabs>

                <div className="space-y-4 lg:sticky lg:top-4">
                    <LeaderboardPanel />
                    <MessagePreview config={config} />
                </div>
            </div>
        </div>
    )
}

/** Live counts stored by the worker, per group. */
function LeaderboardPanel() {
    const [data, setData] = useState<GroupLeaderboard[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => {
        const res = await getInviteLeaderboards()
        if ("error" in res) { setError(res.error); return }
        setError(null)
        setData(res.groups)
    })
    useEffect(load, [])

    async function reset(g: GroupLeaderboard) {
        if (!(await confirmAction({ title: `Reset all invite counts for "${g.group_name}"?`, description: "This can't be undone.", confirmLabel: "Reset counts", danger: true }))) return
        startTransition(async () => {
            const res = await resetInviteGroup(g.group_id)
            if ("error" in res) toast.error(res.error)
            else { toast.success("Counts reset"); load() }
        })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Live leaderboard</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            {!error && data?.length === 0 && <p className="text-xs text-muted-foreground">No invites tracked yet. Counts appear here as members add people.</p>}
            {data?.map(g => (
                <div key={g.group_id} className="rounded-lg border border-border/60 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold truncate">{g.group_name}</p>
                        <div className="flex items-center gap-2 shrink-0">
                            <span className="text-[11px] text-muted-foreground">{g.total} invites</span>
                            <button type="button" onClick={() => reset(g)} className="text-muted-foreground hover:text-rose-600" title="Reset counts">
                                <RotateCcw className="h-3 w-3" />
                            </button>
                        </div>
                    </div>
                    <ol className="space-y-1">
                        {g.rows.slice(0, 5).map((r, i) => (
                            <li key={r.id} className="flex items-center justify-between text-xs">
                                <span className="truncate">{["🥇", "🥈", "🥉"][i] ?? `${i + 1}.`} {r.name || `+${r.id.split("@")[0]}`}</span>
                                <span className="font-semibold">{r.count}</span>
                            </li>
                        ))}
                    </ol>
                </div>
            ))}
        </div>
    )
}

/** Messages rendered by the worker with sample data, refreshed as the form changes. */
function MessagePreview({ config }: { config: InviteTrackerConfig }) {
    const [preview, setPreview] = useState<InvitePreview | null>(null)
    const [error, setError] = useState<string | null>(null)

    useEffect(() => {
        const t = setTimeout(async () => {
            const res = await previewInviteMessages(config)
            if ("error" in res) setError(res.error)
            else { setError(null); setPreview(res) }
        }, 500)
        return () => clearTimeout(t)
    }, [config])

    const bubbles: Array<[string, string | null | undefined]> = [
        [`${config.leaderboard_command} →`, preview?.leaderboard],
        [`${config.my_invites_command} →`, preview?.my_invites],
        ["When someone adds members →", preview?.thank],
        ["On a milestone →", preview?.milestone],
    ]

    return (
        <div className="bg-card rounded-xl border border-border/60 overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border/60">
                <p className="text-sm font-semibold">Message preview</p>
                <p className="text-[11px] text-muted-foreground">Sample data, rendered by the worker</p>
            </div>
            <div className="bg-[#ECE5DD] p-3 space-y-3 max-h-[480px] overflow-y-auto">
                {error && <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2 py-1">{error}</p>}
                {bubbles.filter(([, text]) => text).map(([label, text]) => (
                    <div key={label} className="space-y-1">
                        <p className="text-[10px] text-gray-500">{label}</p>
                        <div className="max-w-[90%] bg-white rounded-lg rounded-tl-none px-2.5 py-1.5 shadow-sm">
                            <p className="text-[13px] whitespace-pre-wrap leading-snug text-gray-800">{text}</p>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    )
}
