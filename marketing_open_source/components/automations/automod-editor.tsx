"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Users, Gavel, BellRing, FlaskConical, Loader2, ShieldCheck, ShieldAlert, ListChecks, MessageSquareWarning } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { getAutomodStatus, saveAutomod, testAutomod, type RecentReply } from "@/app/wa-automation-actions"
import { MEDIA_KINDS, type AutomodAction, type AutomodConfig, type AutomodStatus, type AutomodTestResult, type RuleKey } from "@/lib/automations/automod"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { RecentReplies } from "./recent-replies"
import { TagInput } from "./tag-input"

const ACTIONS: Array<{ v: AutomodAction; label: string }> = [
    { v: "delete_and_warn", label: "Delete + warn" },
    { v: "delete", label: "Delete" },
    { v: "warn", label: "Warn" },
]

const RULE_TITLES: Record<RuleKey, string> = {
    links: "Links", forwarded: "Forwarded messages", media: "Media types", mentions: "Mass mentions", long_message: "Very long messages",
    caps: "ALL CAPS", emoji: "Emoji spam", duplicate: "Repeated messages", flood: "Flooding",
}

type Props = { initialConfig: AutomodConfig; initialEnabled: boolean; status: WorkerStatus; recentReplies: RecentReply[] }

export function AutomodEditor({ initialConfig, initialEnabled, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const set = <K extends keyof AutomodConfig>(k: K, v: AutomodConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const patch = <K extends "strikes" | "notify_admin">(k: K, v: Partial<AutomodConfig[K]>) =>
        setConfig(c => ({ ...c, [k]: { ...c[k], ...v } }))
    const rule = <K extends RuleKey>(k: K, v: Partial<AutomodConfig["rules"][K]>) =>
        setConfig(c => ({ ...c, rules: { ...c.rules, [k]: { ...c.rules[k], ...v } } }))

    const r = config.rules
    const onCount = (Object.keys(r) as RuleKey[]).filter(k => r[k].enabled).length

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveAutomod(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Automod ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="automod"
                title="Automod in groups"
                subtitle="Keeps groups clean — removes links, spam, flooding and unwanted media automatically"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Users} tint="bg-emerald-500/10 text-emerald-600" title="Groups" subtitle="Leave empty to protect every group this number is in">
                        <GroupPicker value={config.groups} onChange={g => set("groups", g)} emptyLabel="All groups" />
                        <ToggleRow label="Don't moderate group admins" checked={config.exempt_admins} onChange={v => set("exempt_admins", v)} />
                        <Field label="Trusted members (never moderated) — phone numbers">
                            <TagInput value={config.whitelist} onChange={v => set("whitelist", v)} placeholder="+91 98765 43210" emptyText="No trusted members" tone="green" />
                        </Field>
                        <p className="text-[11px] text-muted-foreground">To delete messages, this WhatsApp number must be an <b>admin</b> of the group.</p>
                    </Section>

                    <Section icon={ListChecks} tint="bg-amber-500/10 text-amber-600" title="Rules"
                        subtitle={`${onCount} of 9 on — each rule has its own action. The first rule a message breaks is applied.`}>
                        <RuleCard title={RULE_TITLES.links} hint="Websites, short links and hidden ones like shop[dot]com"
                            on={r.links.enabled} action={r.links.action} onToggle={v => rule("links", { enabled: v })} onAction={a => rule("links", { action: a })}>
                            <div className="grid gap-2 sm:grid-cols-2">
                                {([
                                    { v: "all", title: "All links", hint: "Any website or link" },
                                    { v: "invites", title: "Only group invites", hint: "WhatsApp, Telegram, Discord invites" },
                                ] as const).map(o => (
                                    <button key={o.v} type="button" onClick={() => rule("links", { mode: o.v })}
                                        className={`text-left rounded-lg border px-3 py-2 ${r.links.mode === o.v ? "border-teal-400 bg-teal-50" : "border-border/60"}`}>
                                        <span className="block text-xs font-semibold">{o.title}</span>
                                        <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                                    </button>
                                ))}
                            </div>
                            <Field label="Always allowed websites (subdomains included)">
                                <TagInput value={r.links.allow} onChange={v => rule("links", { allow: v })} placeholder="mysite.com, instagram.com" emptyText="No allowed websites" tone="green" />
                            </Field>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.flood} hint="Too many messages from one member in a short time"
                            on={r.flood.enabled} action={r.flood.action} onToggle={v => rule("flood", { enabled: v })} onAction={a => rule("flood", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                More than <NumberBox value={r.flood.max_messages} min={2} max={100} onChange={v => rule("flood", { max_messages: v })} />
                                messages in <NumberBox value={r.flood.seconds} min={3} max={600} onChange={v => rule("flood", { seconds: v })} /> seconds
                            </div>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.duplicate} hint="The same text sent again and again (short replies like “ok” are ignored)"
                            on={r.duplicate.enabled} action={r.duplicate.action} onToggle={v => rule("duplicate", { enabled: v })} onAction={a => rule("duplicate", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                Same message more than <NumberBox value={r.duplicate.limit} min={1} max={20} onChange={v => rule("duplicate", { limit: v })} />
                                times in <NumberBox value={r.duplicate.minutes} min={1} max={1440} onChange={v => rule("duplicate", { minutes: v })} /> minutes
                            </div>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.forwarded} hint="Messages forwarded from other chats"
                            on={r.forwarded.enabled} action={r.forwarded.action} onToggle={v => rule("forwarded", { enabled: v })} onAction={a => rule("forwarded", { action: a })}>
                            <ToggleRow label="Only “Forwarded many times”" hint="Chain messages — normal forwards are allowed"
                                checked={r.forwarded.only_frequent} onChange={v => rule("forwarded", { only_frequent: v })} />
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.media} hint="Block the kinds of media you don't want in the group"
                            on={r.media.enabled} action={r.media.action} onToggle={v => rule("media", { enabled: v })} onAction={a => rule("media", { action: a })}>
                            <div className="flex flex-wrap gap-1.5">
                                {MEDIA_KINDS.map(m => {
                                    const on = r.media.types.includes(m.v)
                                    return (
                                        <button key={m.v} type="button"
                                            onClick={() => rule("media", { types: on ? r.media.types.filter(x => x !== m.v) : [...r.media.types, m.v] })}
                                            className={`text-xs px-2.5 py-1 rounded-md border ${on ? "border-rose-300 bg-rose-50 text-rose-700" : "border-border/60 text-muted-foreground"}`}>
                                            {on ? "✕ " : ""}{m.label}
                                        </button>
                                    )
                                })}
                            </div>
                            {!r.media.types.length && <p className="text-[11px] text-amber-700">Pick at least one type to block.</p>}
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.mentions} hint="Tagging lots of members in one message"
                            on={r.mentions.enabled} action={r.mentions.action} onToggle={v => rule("mentions", { enabled: v })} onAction={a => rule("mentions", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                More than <NumberBox value={r.mentions.max} min={1} max={256} onChange={v => rule("mentions", { max: v })} /> @mentions in one message
                            </div>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.long_message} hint="Walls of text"
                            on={r.long_message.enabled} action={r.long_message.action} onToggle={v => rule("long_message", { enabled: v })} onAction={a => rule("long_message", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                Longer than <NumberBox value={r.long_message.max_chars} min={50} max={65000} onChange={v => rule("long_message", { max_chars: v })} wide /> characters
                            </div>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.caps} hint="SHOUTING — messages with at least 10 letters"
                            on={r.caps.enabled} action={r.caps.action} onToggle={v => rule("caps", { enabled: v })} onAction={a => rule("caps", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                <NumberBox value={r.caps.percent} min={30} max={100} onChange={v => rule("caps", { percent: v })} />% or more of the letters are capitals
                            </div>
                        </RuleCard>

                        <RuleCard title={RULE_TITLES.emoji} hint="Too many emojis in one message"
                            on={r.emoji.enabled} action={r.emoji.action} onToggle={v => rule("emoji", { enabled: v })} onAction={a => rule("emoji", { action: a })}>
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                More than <NumberBox value={r.emoji.max} min={1} max={500} onChange={v => rule("emoji", { max: v })} /> emojis
                            </div>
                        </RuleCard>
                    </Section>

                    <Section icon={MessageSquareWarning} tint="bg-orange-500/10 text-orange-600" title="Warning message"
                        subtitle="Posted for rules set to “Delete + warn” or “Warn”. At most one warning per member per rule each minute.">
                        <Field label="{{mention}} = the member, {{reason}} = the rule they broke">
                            <Textarea value={config.warning} onChange={e => set("warning", e.target.value)} rows={2} className="text-sm rounded-lg" />
                        </Field>
                    </Section>

                    <Section icon={Gavel} tint="bg-rose-500/10 text-rose-600" title="Strikes" subtitle="Track repeat offenders across all rules">
                        <ToggleRow label="Count strikes" hint="A flood of messages counts as one strike, not one per message" checked={config.strikes.enabled} onChange={v => patch("strikes", { enabled: v })} />
                        {config.strikes.enabled && (
                            <div className="space-y-3 pl-1">
                                <div className="grid gap-3 sm:grid-cols-2">
                                    <Field label="Strikes allowed">
                                        <Input type="number" min={1} max={50} value={config.strikes.limit} onChange={e => patch("strikes", { limit: Number(e.target.value) })} className="h-9 text-sm" />
                                    </Field>
                                    <Field label="Within (hours)">
                                        <Input type="number" min={1} value={config.strikes.window_hours} onChange={e => patch("strikes", { window_hours: Number(e.target.value) })} className="h-9 text-sm" />
                                    </Field>
                                </div>
                                <ToggleRow label="Remove the member from the group on the last strike" hint="Needs the bot to be a group admin"
                                    checked={config.strikes.remove_member} onChange={v => patch("strikes", { remove_member: v })} />
                                {config.strikes.remove_member && (
                                    <Field label="Removal message">
                                        <Input value={config.strikes.final_warning} onChange={e => patch("strikes", { final_warning: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                )}
                            </div>
                        )}
                    </Section>

                    <Section icon={BellRing} tint="bg-sky-500/10 text-sky-600" title="Alert an admin" subtitle="Send each action (member, rule, message) to a WhatsApp number">
                        <ToggleRow label="Send alerts" checked={config.notify_admin.enabled} onChange={v => patch("notify_admin", { enabled: v })} />
                        {config.notify_admin.enabled && (
                            <Input value={config.notify_admin.number} onChange={e => patch("notify_admin", { number: e.target.value })} placeholder="+91 98765 43210" className="h-9 text-sm w-60" />
                        )}
                    </Section>
                </div>

                <div className="space-y-4 lg:sticky lg:top-4">
                    <TestPanel config={config} />
                    <GroupStatusPanel config={config} />
                    <RecentReplies replies={recentReplies} emptyText="Nothing caught yet. Messages automod acts on show up here." />
                </div>
            </div>
        </div>
    )
}

function RuleCard({ title, hint, on, action, onToggle, onAction, children }: {
    title: string
    hint: string
    on: boolean
    action: AutomodAction
    onToggle: (v: boolean) => void
    onAction: (a: AutomodAction) => void
    children?: React.ReactNode
}) {
    return (
        <div className={`rounded-lg border px-3 py-2.5 space-y-2.5 ${on ? "border-teal-200 bg-teal-50/30" : "border-border/60"}`}>
            <div className="flex flex-wrap items-center gap-3">
                <div className="flex-1 min-w-[160px]">
                    <span className="block text-xs font-semibold">{title}</span>
                    <span className="block text-[11px] text-muted-foreground">{hint}</span>
                </div>
                {on && (
                    <div className="inline-flex rounded-md border border-border/60 overflow-hidden" role="group" aria-label={`${title} action`}>
                        {ACTIONS.map(a => (
                            <button key={a.v} type="button" onClick={() => onAction(a.v)}
                                className={`text-[11px] px-2 py-1 ${action === a.v ? "bg-teal-600 text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}>
                                {a.label}
                            </button>
                        ))}
                    </div>
                )}
                <Switch checked={on} onCheckedChange={onToggle} aria-label={`Turn ${title} ${on ? "off" : "on"}`} />
            </div>
            {on && children}
        </div>
    )
}

function NumberBox({ value, min, max, onChange, wide }: { value: number; min: number; max: number; onChange: (v: number) => void; wide?: boolean }) {
    return (
        <Input type="number" min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))}
            className={`h-8 text-xs inline-block ${wide ? "w-24" : "w-16"}`} />
    )
}

const TEST_TYPES = [{ v: "chat", label: "Text" }, ...MEDIA_KINDS.map(m => ({
    v: { sticker: "sticker", image: "image", video: "video", audio: "ptt", document: "document", contact: "vcard", location: "location", poll: "poll_creation" }[m.v],
    label: m.label,
}))]

function TestPanel({ config }: { config: AutomodConfig }) {
    const [text, setText] = useState("")
    const [type, setType] = useState("chat")
    const [forward, setForward] = useState<"no" | "once" | "many">("no")
    const [times, setTimes] = useState(1)
    const [result, setResult] = useState<AutomodTestResult | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()

    const canRun = type !== "chat" || !!text.trim()

    function run() {
        if (!canRun) return
        startTransition(async () => {
            const res = await testAutomod(config, { text, type, forwarded: forward !== "no", frequent: forward === "many", times })
            if ("error" in res) { setError(res.error); setResult(null); return }
            setError(null)
            setResult(res)
        })
    }

    const v = result?.violation
    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <p className="text-sm font-semibold inline-flex items-center gap-1.5"><FlaskConical className="h-4 w-4 text-teal-600" />Test a message</p>
            <Textarea value={text} onChange={e => setText(e.target.value)} rows={3}
                placeholder={type === "chat" ? "Type a message a member might send…" : "Caption (optional)"} className="text-sm rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
                <Field label="Type">
                    <select value={type} onChange={e => setType(e.target.value)} className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs">
                        {TEST_TYPES.map(t => <option key={t.v} value={t.v}>{t.label}</option>)}
                    </select>
                </Field>
                <Field label="Forwarded">
                    <select value={forward} onChange={e => setForward(e.target.value as typeof forward)} className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs">
                        <option value="no">No</option>
                        <option value="once">Forwarded</option>
                        <option value="many">Many times</option>
                    </select>
                </Field>
            </div>
            <Field label="Send it this many times in a row (1 per second) — for flood / repeat rules">
                <Input type="number" min={1} max={50} value={times} onChange={e => setTimes(Math.min(50, Math.max(1, Number(e.target.value) || 1)))} className="h-8 text-xs w-20" />
            </Field>
            <button type="button" onClick={run} disabled={isPending || !canRun}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50">
                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}Check
            </button>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            {result && (
                <div className={`rounded-lg border p-3 space-y-1 text-xs ${v ? "bg-rose-50 border-rose-200 text-rose-800" : "bg-emerald-50 border-emerald-200 text-emerald-800"}`}>
                    <p className="font-semibold inline-flex items-center gap-1.5">
                        {v ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                        {v ? `Would be ${v.action === "warn" ? "warned" : v.action === "delete" ? "deleted" : "deleted + warned"}` : "Allowed"}
                    </p>
                    {v && <p>Rule: {RULE_TITLES[v.rule]} — {v.detail}</p>}
                    {v && times > 1 && <p className="opacity-80">Caught on message {result.sent} of {times}.</p>}
                    {!v && times > 1 && <p className="opacity-80">All {times} copies allowed.</p>}
                </div>
            )}
            <p className="text-[10px] text-muted-foreground">Uses your unsaved settings. Nothing is deleted or sent.</p>
        </div>
    )
}

function GroupStatusPanel({ config }: { config: AutomodConfig }) {
    const [status, setStatus] = useState<AutomodStatus | null>(null)
    const latest = useRef(config)
    useEffect(() => { latest.current = config })
    // only re-check when the selected groups change, not on every keystroke
    const groupsKey = config.groups.map(g => g.id).join(",")

    useEffect(() => {
        let cancelled = false
        getAutomodStatus(latest.current).then(res => { if (!cancelled && !("error" in res)) setStatus(res) })
        return () => { cancelled = true }
    }, [groupsKey])

    if (!status || !config.groups.length) return null
    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-2">
            <p className="text-sm font-semibold">Can the bot delete?</p>
            {!status.whatsapp_ready && <p className="text-xs text-muted-foreground">Connect WhatsApp to check admin rights.</p>}
            {status.groups.map(g => (
                <div key={g.id} className="flex items-center justify-between text-xs gap-2">
                    <span className="truncate">{g.name || g.id}</span>
                    {g.bot_is_admin === null ? <span className="text-muted-foreground">unknown</span>
                        : g.bot_is_admin ? <span className="text-emerald-600 font-medium">✓ admin</span>
                            : <span className="text-rose-600 font-medium">✗ not admin</span>}
                </div>
            ))}
        </div>
    )
}
