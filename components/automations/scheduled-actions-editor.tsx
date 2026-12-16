"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarClock, Plus, Trash2, ChevronDown, ChevronRight, Send, Loader2, Users, Phone, Globe, AlertTriangle, CheckCircle2, Copy } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { previewScheduledActions, saveScheduledActions, sendScheduledNow, type RecentReply } from "@/app/wa-automation-actions"
import {
    MAX_ITEMS, newScheduledItem, type ItemPreview, type ScheduledActionsConfig, type ScheduledItem,
} from "@/lib/automations/scheduled-actions"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { TagInput } from "./tag-input"
import { RecentReplies } from "./recent-replies"
import { SchedulePicker, repeatLabel } from "./schedule-picker"
import { confirmAction } from "@/components/confirm-dialog"

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

type Props = { initialConfig: ScheduledActionsConfig; initialEnabled: boolean; status: WorkerStatus; recentReplies: RecentReply[] }

const fmt = (iso: string, tz: string) =>
    new Date(iso).toLocaleString("en-IN", { timeZone: tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })

export function ScheduledActionsEditor({ initialConfig, initialEnabled, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const [previews, setPreviews] = useState<Record<string, ItemPreview>>({})
    const [previewError, setPreviewError] = useState<string | null>(null)
    const [openId, setOpenId] = useState<string | null>(initialConfig.items[0]?.id ?? null)
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const updateItem = (id: string, patch: Partial<ScheduledItem>) =>
        setConfig(c => ({ ...c, items: c.items.map(it => (it.id === id ? { ...it, ...patch } : it)) }))

    // next run times come from the worker (same schedule maths it runs with)
    useEffect(() => {
        const t = setTimeout(async () => {
            const res = await previewScheduledActions(config)
            if ("error" in res) { setPreviewError(res.error); return }
            setPreviewError(null)
            setPreviews(Object.fromEntries(res.items.map(p => [p.id, p])))
        }, 500)
        return () => clearTimeout(t)
    }, [config])

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveScheduledActions(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Scheduled actions ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function addItem(copyOf?: ScheduledItem) {
        const item = copyOf ? { ...structuredClone(copyOf), id: newScheduledItem().id, name: `${copyOf.name || "Message"} (copy)` } : newScheduledItem()
        setConfig(c => ({ ...c, items: [...c.items, item] }))
        setOpenId(item.id)
    }

    const upcoming = config.items
        .filter(it => it.enabled)
        .flatMap(it => (previews[it.id]?.next_runs ?? []).map(at => ({ at, item: it })))
        .sort((a, b) => a.at.localeCompare(b.at))
        .slice(0, 8)

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="scheduled_actions"
                title="Scheduled actions"
                subtitle="Send WhatsApp messages to contacts and groups on a schedule"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Globe} tint="bg-teal-500/10 text-teal-600" title="General">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Timezone (all times below)">
                                <Select value={config.timezone} onValueChange={v => setConfig(c => ({ ...c, timezone: v }))}>
                                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                    <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                                </Select>
                            </Field>
                            <Field label="Gap between recipients (seconds)">
                                <Input type="number" min={1} max={120} value={config.gap_seconds}
                                    onChange={e => setConfig(c => ({ ...c, gap_seconds: Number(e.target.value) }))} className="h-9 text-sm" />
                            </Field>
                        </div>
                        {previewError && <p className="text-[11px] text-rose-600">Worker unreachable — next-run times unavailable ({previewError})</p>}
                    </Section>

                    {config.items.length === 0 && (
                        <div className="bg-card rounded-xl border border-dashed border-border p-10 text-center space-y-2">
                            <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground" />
                            <p className="text-sm font-medium">No scheduled messages yet</p>
                            <p className="text-xs text-muted-foreground">e.g. a good-morning message to a group every day, or an offer to customers next Friday.</p>
                        </div>
                    )}

                    {config.items.map(item => (
                        <ScheduledItemCard
                            key={item.id}
                            item={item}
                            config={config}
                            preview={previews[item.id]}
                            open={openId === item.id}
                            onToggleOpen={() => setOpenId(o => (o === item.id ? null : item.id))}
                            onChange={patch => updateItem(item.id, patch)}
                            onDuplicate={() => addItem(item)}
                            onRemove={async () => {
                                if (!(await confirmAction({ title: `Delete "${item.name || "this scheduled message"}"?`, description: "Save to apply.", danger: true }))) return
                                setConfig(c => ({ ...c, items: c.items.filter(it => it.id !== item.id) }))
                            }}
                        />
                    ))}

                    <button type="button" onClick={() => addItem()} disabled={config.items.length >= MAX_ITEMS}
                        className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-3 text-muted-foreground hover:text-teal-700 hover:border-teal-300 bg-card disabled:opacity-50">
                        <Plus className="h-4 w-4" />Add scheduled message
                    </button>
                </div>

                <div className="space-y-4 lg:sticky lg:top-4">
                    <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
                        <p className="text-sm font-semibold">Upcoming</p>
                        {!enabled && <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">Automation is off — nothing will be sent until you turn it on.</p>}
                        {upcoming.length === 0 ? (
                            <p className="text-xs text-muted-foreground">Nothing scheduled.</p>
                        ) : (
                            <ul className="space-y-2">
                                {upcoming.map(({ at, item }) => (
                                    <li key={item.id + at} className="flex items-start gap-2 text-xs">
                                        <CalendarClock className="h-3.5 w-3.5 mt-0.5 text-teal-600 shrink-0" />
                                        <span className="min-w-0">
                                            <span className="block font-medium">{fmt(at, config.timezone)}</span>
                                            <span className="block text-muted-foreground truncate">{item.name || "Untitled"} → {previews[item.id]?.recipients ?? 0} recipient(s)</span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {dirty && <p className="text-[11px] text-muted-foreground">Showing your unsaved changes — save to apply them.</p>}
                    </div>
                    <RecentReplies replies={recentReplies} emptyText="Nothing sent yet. Sent scheduled messages show up here." />
                </div>
            </div>
        </div>
    )
}

function ScheduledItemCard({ item, config, preview, open, onToggleOpen, onChange, onDuplicate, onRemove }: {
    item: ScheduledItem
    config: ScheduledActionsConfig
    preview?: ItemPreview
    open: boolean
    onToggleOpen: () => void
    onChange: (patch: Partial<ScheduledItem>) => void
    onDuplicate: () => void
    onRemove: () => void
}) {
    const [sending, startSending] = useTransition()
    const s = item.schedule
    const recipients = preview?.recipients ?? item.numbers.length + item.groups.length

    async function sendNow() {
        if (!(await confirmAction({ title: `Send "${item.name || "this message"}" now?`, description: `It goes to ${recipients} recipient(s). This really sends on WhatsApp.`, confirmLabel: "Send now" }))) return
        startSending(async () => {
            const res = await sendScheduledNow(config, item.id)
            if ("error" in res) toast.error(res.error)
            else if (res.failed) toast.warning(`Sent ${res.sent}, failed ${res.failed}: ${res.errors[0] ?? ""}`)
            else toast.success(`Sent to ${res.sent} recipient(s)`)
        })
    }

    const summary = preview?.warning
        ? <span className="inline-flex items-center gap-1 text-amber-700"><AlertTriangle className="h-3 w-3" />{preview.warning}</span>
        : preview?.next_runs[0]
            ? <span className="text-muted-foreground">Next: {fmt(preview.next_runs[0], config.timezone)}</span>
            : null

    return (
        <div className={`bg-card rounded-xl border ${open ? "border-teal-300" : "border-border/60"}`}>
            <div className="flex items-center gap-2 p-3">
                <button type="button" onClick={onToggleOpen} className="p-1 text-muted-foreground" aria-label={open ? "Collapse" : "Expand"}>
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <button type="button" onClick={onToggleOpen} className="flex-1 min-w-0 text-left">
                    <p className="text-sm font-semibold truncate">{item.name || "Untitled scheduled message"}</p>
                    <p className="text-[11px] truncate">
                        {repeatLabel(s.repeat)} at {s.time} · {recipients} recipient(s) {summary && <>· {summary}</>}
                    </p>
                </button>
                <Switch checked={item.enabled} onCheckedChange={v => onChange({ enabled: v })} aria-label="Enable this message" />
            </div>

            {open && (
                <div className="px-4 pb-4 space-y-4 border-t border-border/60 pt-4">
                    <Field label="Name (only you see this)">
                        <Input value={item.name} onChange={e => onChange({ name: e.target.value })} placeholder="e.g. Good morning — community group" className="h-9 text-sm" />
                    </Field>

                    <div className="space-y-2">
                        <p className="text-xs font-medium inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />Contacts</p>
                        <TagInput value={item.numbers} onChange={v => onChange({ numbers: v })} placeholder="+91 98765 43210 — paste many, comma separated" emptyText="No contacts" />
                    </div>
                    <div className="space-y-2">
                        <p className="text-xs font-medium inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Groups</p>
                        <GroupPicker value={item.groups} onChange={g => onChange({ groups: g })} />
                    </div>

                    <Field label="Message">
                        <Textarea value={item.message} onChange={e => onChange({ message: e.target.value })} rows={4}
                            placeholder={"Good morning everyone! ☀️ Today is {{day}}, {{date}}."} className="text-sm rounded-lg" />
                    </Field>
                    <p className="text-[11px] text-muted-foreground -mt-2">{"{{day}}"} · {"{{date}}"} · {"{{time}}"} are filled in at send time. WhatsApp formatting: *bold* _italic_</p>

                    <div className="space-y-2">
                        <p className="text-xs font-medium">When</p>
                        <SchedulePicker schedule={s} timezone={config.timezone} onChange={schedule => onChange({ schedule })} />
                    </div>

                    {preview && (
                        <div className="rounded-lg bg-muted/50 p-3 space-y-1.5 text-xs">
                            {preview.next_runs.length > 0 && (
                                <p><span className="text-muted-foreground">Next sends:</span> {preview.next_runs.map(r => fmt(r, config.timezone)).join(" · ")}</p>
                            )}
                            {preview.last_run && (
                                <p className="inline-flex items-center gap-1 text-emerald-700">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Last sent {new Date(preview.last_run.at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })} — {preview.last_run.status === "sending" ? "sending…" : `${preview.last_run.sent} sent${preview.last_run.failed ? `, ${preview.last_run.failed} failed` : ""}`}
                                </p>
                            )}
                            {preview.warning && <p className="text-amber-700">{preview.warning}</p>}
                            {item.message.trim() && (
                                <div className="pt-1">
                                    <p className="text-muted-foreground mb-1">Will look like:</p>
                                    <div className="inline-block max-w-full bg-[#DCF8C6] rounded-lg px-2.5 py-1.5 whitespace-pre-wrap text-[13px] text-gray-800">{preview.rendered}</div>
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex gap-1">
                            <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted">
                                <Copy className="h-3.5 w-3.5" />Duplicate
                            </button>
                            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-600 px-2 py-1 rounded-md hover:bg-muted">
                                <Trash2 className="h-3.5 w-3.5" />Delete
                            </button>
                        </div>
                        <button type="button" onClick={sendNow} disabled={sending || !recipients || !item.message.trim()}
                            className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md border border-[#25D366] text-[#128C7E] hover:bg-[#25D366]/10 disabled:opacity-50">
                            {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}Send now (test)
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
