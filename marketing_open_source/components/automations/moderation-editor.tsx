"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Ban, Users, Gavel, Sparkles, BellRing, FlaskConical, Eye, EyeOff, Loader2, ShieldCheck, ShieldAlert, Search, X, Crown } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getModerationStatus, saveModeration, testModeration, type RecentReply } from "@/app/wa-automation-actions"
import { AI_CATEGORIES, MAX_WORDS, type ModerationAction, type ModerationConfig, type ModerationStatus, type ModerationTestResult } from "@/lib/automations/moderation"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { RecentReplies } from "./recent-replies"

const ACTIONS: Array<{ v: ModerationAction; title: string; hint: string }> = [
    { v: "delete_and_warn", title: "Delete + warn", hint: "Remove the message and post a warning" },
    { v: "delete", title: "Delete silently", hint: "Remove the message, say nothing" },
    { v: "warn", title: "Warn only", hint: "Keep the message, post a warning" },
]

type Props = { initialConfig: ModerationConfig; initialEnabled: boolean; status: WorkerStatus; recentReplies: RecentReply[] }

export function ModerationEditor({ initialConfig, initialEnabled, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const set = <K extends keyof ModerationConfig>(k: K, v: ModerationConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const patch = <K extends "strikes" | "notify_admin" | "ai">(k: K, v: Partial<ModerationConfig[K]>) =>
        setConfig(c => ({ ...c, [k]: { ...c[k], ...v } }))

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveModeration(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Moderation ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="hate_speech_prevention"
                title="AI Hate Speech & Violence Prevention"
                subtitle="Automatically removes group messages that contain blocked words or abuse"
                pro
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Ban} tint="bg-rose-500/10 text-rose-600" title="Blocked words"
                        subtitle="Messages containing any of these are removed. Add words or phrases in any language.">
                        <WordList words={config.words} onChange={w => set("words", w)} />
                        <div className="grid gap-2 sm:grid-cols-2">
                            {([
                                { v: "word", title: "Whole words only", hint: "“idiot” matches “you idiot”, not “idiotic”" },
                                { v: "contains", title: "Anywhere in text", hint: "Also matches inside other words — stricter" },
                            ] as const).map(o => (
                                <button key={o.v} type="button" onClick={() => set("match", o.v)}
                                    className={`text-left rounded-lg border px-3 py-2 ${config.match === o.v ? "border-teal-400 bg-teal-50" : "border-border/60"}`}>
                                    <span className="block text-xs font-semibold">{o.title}</span>
                                    <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                                </button>
                            ))}
                        </div>
                        <ToggleRow label="Smart matching" hint="Also catch tricks like 1d10t, i.d.i.o.t, iiidiooot"
                            checked={config.smart_match} onChange={v => set("smart_match", v)} />
                    </Section>

                    <Section icon={Sparkles} tint="bg-teal-500/10 text-teal-600" title="AI detection" subtitle="Also catch abuse that isn't in your word list — the AI understands context and Hinglish">
                        <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Crown className="h-2.5 w-2.5" />PRO
                            </span>
                            <span className="text-[11px] text-muted-foreground">Checks every message that passes the word list — uses AI credits.</span>
                        </div>
                        <ToggleRow label="Use AI detection" checked={config.ai.enabled} onChange={v => patch("ai", { enabled: v })} />
                        {config.ai.enabled && (
                            <div className="grid gap-2 sm:grid-cols-2">
                                {AI_CATEGORIES.map(c => {
                                    const on = config.ai.categories.includes(c.v)
                                    return (
                                        <button key={c.v} type="button"
                                            onClick={() => patch("ai", { categories: on ? config.ai.categories.filter(x => x !== c.v) : [...config.ai.categories, c.v] })}
                                            className={`text-left rounded-lg border px-3 py-2 ${on ? "border-teal-400 bg-teal-50" : "border-border/60"}`}>
                                            <span className="block text-xs font-semibold">{on ? "✓ " : ""}{c.label}</span>
                                            <span className="block text-[11px] text-muted-foreground">{c.hint}</span>
                                        </button>
                                    )
                                })}
                            </div>
                        )}
                    </Section>

                    <Section icon={Users} tint="bg-emerald-500/10 text-emerald-600" title="Groups" subtitle="Leave empty to protect every group this number is in">
                        <GroupPicker value={config.groups} onChange={g => set("groups", g)} emptyLabel="All groups" />
                        <ToggleRow label="Don't moderate group admins" checked={config.exempt_admins} onChange={v => set("exempt_admins", v)} />
                        <p className="text-[11px] text-muted-foreground">To delete messages, this WhatsApp number must be an <b>admin</b> of the group.</p>
                    </Section>

                    <Section icon={Gavel} tint="bg-amber-500/10 text-amber-600" title="What happens">
                        <div className="grid gap-2 sm:grid-cols-3">
                            {ACTIONS.map(o => (
                                <button key={o.v} type="button" onClick={() => set("action", o.v)}
                                    className={`text-left rounded-lg border px-3 py-2 ${config.action === o.v ? "border-teal-400 bg-teal-50" : "border-border/60"}`}>
                                    <span className="block text-xs font-semibold">{o.title}</span>
                                    <span className="block text-[11px] text-muted-foreground">{o.hint}</span>
                                </button>
                            ))}
                        </div>
                        {config.action !== "delete" && (
                            <Field label="Warning message ({{mention}} = the member)">
                                <Textarea value={config.warning} onChange={e => set("warning", e.target.value)} rows={2} className="text-sm rounded-lg" />
                            </Field>
                        )}

                        <ToggleRow label="Count strikes" hint="Track repeat offenders" checked={config.strikes.enabled} onChange={v => patch("strikes", { enabled: v })} />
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

                    <Section icon={BellRing} tint="bg-sky-500/10 text-sky-600" title="Alert an admin" subtitle="Send every removed message, sender and reason to a WhatsApp number">
                        <ToggleRow label="Send alerts" checked={config.notify_admin.enabled} onChange={v => patch("notify_admin", { enabled: v })} />
                        {config.notify_admin.enabled && (
                            <Input value={config.notify_admin.number} onChange={e => patch("notify_admin", { number: e.target.value })} placeholder="+91 98765 43210" className="h-9 text-sm w-60" />
                        )}
                    </Section>
                </div>

                <div className="space-y-4 lg:sticky lg:top-4">
                    <TestPanel config={config} />
                    <GroupStatusPanel config={config} />
                    <RecentReplies replies={recentReplies} emptyText="Nothing removed yet. Removed messages show up here." />
                </div>
            </div>
        </div>
    )
}

/** Big word lists: add many at once, search, hide them while screen-sharing. */
function WordList({ words, onChange }: { words: string[]; onChange: (w: string[]) => void }) {
    const [draft, setDraft] = useState("")
    const [query, setQuery] = useState("")
    const [hidden, setHidden] = useState(false)

    function add(raw: string) {
        const next = [...words]
        for (const w of raw.split(/[,\n]/).map(s => s.trim().toLowerCase()).filter(Boolean)) if (!next.includes(w)) next.push(w)
        if (next.length > MAX_WORDS) toast.error(`Max ${MAX_WORDS} words`)
        onChange(next.slice(0, MAX_WORDS))
        setDraft("")
    }

    const shown = words.filter(w => w.includes(query.trim().toLowerCase()))

    return (
        <div className="space-y-2">
            <Textarea
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); add(draft) } }}
                rows={2}
                placeholder="Type a word and press Enter — or paste many, separated by commas or new lines"
                className="text-sm rounded-lg"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-muted-foreground">{words.length} word(s)</span>
                <div className="flex items-center gap-1.5">
                    {words.length > 12 && (
                        <div className="relative">
                            <Search className="h-3 w-3 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                            <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search" className="h-7 text-xs pl-6 w-32" />
                        </div>
                    )}
                    <button type="button" onClick={() => setHidden(h => !h)} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted">
                        {hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}{hidden ? "Show" : "Hide"}
                    </button>
                    {words.length > 0 && (
                        <button type="button" onClick={() => confirm("Remove all blocked words?") && onChange([])} className="text-[11px] text-muted-foreground hover:text-rose-600 px-2 py-1 rounded-md hover:bg-muted">
                            Clear all
                        </button>
                    )}
                    <button type="button" onClick={() => add(draft)} disabled={!draft.trim()} className="text-[11px] font-medium text-teal-700 px-2 py-1 rounded-md hover:bg-teal-50 disabled:opacity-40">
                        Add
                    </button>
                </div>
            </div>
            <div className={`flex flex-wrap gap-1.5 max-h-48 overflow-y-auto ${hidden ? "blur-sm select-none" : ""}`}>
                {shown.map(w => (
                    <span key={w} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border bg-rose-50 text-rose-700 border-rose-200">
                        {w}
                        <button type="button" onClick={() => onChange(words.filter(x => x !== w))} aria-label={`Remove ${w}`}><X className="h-3 w-3" /></button>
                    </span>
                ))}
                {!words.length && <p className="text-xs text-muted-foreground italic">No blocked words yet</p>}
            </div>
        </div>
    )
}

function TestPanel({ config }: { config: ModerationConfig }) {
    const [text, setText] = useState("")
    const [result, setResult] = useState<ModerationTestResult | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [isPending, startTransition] = useTransition()

    function run() {
        if (!text.trim()) return
        startTransition(async () => {
            const res = await testModeration(config, text)
            if ("error" in res) { setError(res.error); setResult(null); return }
            setError(null)
            setResult(res)
        })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <p className="text-sm font-semibold inline-flex items-center gap-1.5"><FlaskConical className="h-4 w-4 text-teal-600" />Test a message</p>
            <Textarea value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Type a message a member might send…" className="text-sm rounded-lg" />
            <button type="button" onClick={run} disabled={isPending || !text.trim()}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-md bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50">
                {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FlaskConical className="h-3.5 w-3.5" />}Check
            </button>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            {result && (
                <div className={`rounded-lg border p-3 space-y-1 text-xs ${result.flagged ? "bg-rose-50 border-rose-200 text-rose-800" : "bg-emerald-50 border-emerald-200 text-emerald-800"}`}>
                    <p className="font-semibold inline-flex items-center gap-1.5">
                        {result.flagged ? <ShieldAlert className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                        {result.flagged ? `Would be ${result.action === "warn" ? "warned" : "removed"}` : "Allowed"}
                    </p>
                    {result.words.length > 0 && <p>Blocked word(s): {result.words.join(", ")}</p>}
                    {result.ai?.flagged && <p>AI: {result.ai.category ?? "flagged"} — {result.ai.reason}</p>}
                    {result.ai && !result.ai.flagged && <p>AI: looks fine</p>}
                    {result.ai_status === "unavailable" && <p className="text-amber-700">AI check unavailable — add a valid ANTHROPIC_API_KEY to the worker.</p>}
                    {result.ai_status === "skipped" && <p className="opacity-70">AI not needed — a blocked word already matched.</p>}
                </div>
            )}
            <p className="text-[10px] text-muted-foreground">Uses your unsaved settings. Nothing is deleted or sent.</p>
        </div>
    )
}

function GroupStatusPanel({ config }: { config: ModerationConfig }) {
    const [status, setStatus] = useState<ModerationStatus | null>(null)
    const latest = useRef(config)
    latest.current = config
    // only re-check when the selected groups change, not on every keystroke
    const groupsKey = config.groups.map(g => g.id).join(",")

    useEffect(() => {
        let cancelled = false
        getModerationStatus(latest.current).then(res => { if (!cancelled && !("error" in res)) setStatus(res) })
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
