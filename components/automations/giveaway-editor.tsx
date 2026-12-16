"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Gift, Plus, Trash2, ChevronDown, ChevronRight, Copy, Trophy, Loader2, Shuffle, Flag, Globe, Users, MessageSquareText } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { endGiveawayNow, previewGiveaways, rerollGiveaway, saveGiveaways } from "@/app/wa-automation-actions"
import { MAX_GIVEAWAYS, MAX_WINNERS, newGiveaway, type Giveaway, type GiveawayConfig, type GiveawayPreview, type GiveawayStatus } from "@/lib/automations/giveaway"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { GroupPicker } from "./group-picker"
import { confirmAction } from "@/components/confirm-dialog"

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

const STATUS: Record<GiveawayStatus, { label: string; cls: string }> = {
    draft: { label: "Draft", cls: "bg-slate-100 text-slate-600" },
    scheduled: { label: "Scheduled", cls: "bg-sky-50 text-sky-700" },
    running: { label: "Live", cls: "bg-emerald-50 text-emerald-700" },
    drawing: { label: "Drawing…", cls: "bg-amber-50 text-amber-700" },
    ended: { label: "Ended", cls: "bg-teal-50 text-teal-700" },
}

type Props = { initialConfig: GiveawayConfig; initialEnabled: boolean; status: WorkerStatus }

export function GiveawayEditor({ initialConfig, initialEnabled, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const [previews, setPreviews] = useState<Record<string, GiveawayPreview>>({})
    const [previewError, setPreviewError] = useState<string | null>(null)
    const [openId, setOpenId] = useState<string | null>(initialConfig.items[0]?.id ?? null)
    const [refresh, setRefresh] = useState(0)
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const update = (id: string, patch: Partial<Giveaway>) =>
        setConfig(c => ({ ...c, items: c.items.map(g => (g.id === id ? { ...g, ...patch } : g)) }))

    useEffect(() => {
        const t = setTimeout(async () => {
            const res = await previewGiveaways(config)
            if ("error" in res) { setPreviewError(res.error); return }
            setPreviewError(null)
            setPreviews(Object.fromEntries(res.items.map(p => [p.id, p])))
        }, 500)
        return () => clearTimeout(t)
    }, [config, refresh])

    // live entry counts while a giveaway is running
    useEffect(() => {
        const i = setInterval(() => setRefresh(n => n + 1), 30_000)
        return () => clearInterval(i)
    }, [])

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveGiveaways(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Giveaways ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function add(copyOf?: Giveaway) {
        const g = copyOf ? { ...structuredClone(copyOf), id: newGiveaway().id, name: `${copyOf.name || "Giveaway"} (copy)` } : newGiveaway()
        setConfig(c => ({ ...c, items: [...c.items, g] }))
        setOpenId(g.id)
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="giveaway"
                title="Giveaway automation"
                subtitle="Members send a keyword in the group to enter — winners are picked at random and announced"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="space-y-4">
                <Section icon={Globe} tint="bg-teal-500/10 text-teal-600" title="Timezone" subtitle="Start and end times below are in this timezone">
                    <Select value={config.timezone} onValueChange={v => setConfig(c => ({ ...c, timezone: v }))}>
                        <SelectTrigger className="h-9 text-sm w-60"><SelectValue /></SelectTrigger>
                        <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                    </Select>
                    {previewError && <p className="text-[11px] text-rose-600">Worker unreachable — live status unavailable ({previewError})</p>}
                    {!enabled && config.items.length > 0 && (
                        <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">Automation is off — giveaways won&apos;t start, take entries or draw until you turn it on.</p>
                    )}
                </Section>

                {config.items.length === 0 && (
                    <div className="bg-card rounded-xl border border-dashed border-border p-10 text-center space-y-2">
                        <Gift className="h-8 w-8 mx-auto text-muted-foreground" />
                        <p className="text-sm font-medium">No giveaways yet</p>
                        <p className="text-xs text-muted-foreground">Create one — e.g. “Win a ₹1000 voucher, send #join to enter”.</p>
                    </div>
                )}

                {config.items.map(g => (
                    <GiveawayCard
                        key={g.id}
                        g={g}
                        config={config}
                        preview={previews[g.id]}
                        dirty={dirty}
                        open={openId === g.id}
                        onToggleOpen={() => setOpenId(o => (o === g.id ? null : g.id))}
                        onChange={patch => update(g.id, patch)}
                        onDuplicate={() => add(g)}
                        onRemove={async () => {
                            if (!(await confirmAction({ title: `Delete "${g.name || g.prize || "this giveaway"}"?`, description: "Its entries are kept but no longer shown. Save to apply.", danger: true }))) return
                            setConfig(c => ({ ...c, items: c.items.filter(x => x.id !== g.id) }))
                        }}
                        onChanged={() => setRefresh(n => n + 1)}
                    />
                ))}

                <button type="button" onClick={() => add()} disabled={config.items.length >= MAX_GIVEAWAYS}
                    className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-3 text-muted-foreground hover:text-teal-700 hover:border-teal-300 bg-card disabled:opacity-50">
                    <Plus className="h-4 w-4" />New giveaway
                </button>
            </div>
        </div>
    )
}

function GiveawayCard({ g, config, preview, dirty, open, onToggleOpen, onChange, onDuplicate, onRemove, onChanged }: {
    g: Giveaway
    config: GiveawayConfig
    preview?: GiveawayPreview
    dirty: boolean
    open: boolean
    onToggleOpen: () => void
    onChange: (patch: Partial<Giveaway>) => void
    onDuplicate: () => void
    onRemove: () => void
    onChanged: () => void
}) {
    const [busy, startBusy] = useTransition()
    const st = STATUS[preview?.status ?? "draft"]
    const setMsg = (patch: Partial<Giveaway["messages"]>) => onChange({ messages: { ...g.messages, ...patch } })

    async function act(kind: "end" | "reroll") {
        const ok = await confirmAction(kind === "end"
            ? { title: `End "${g.prize}" now?`, description: "The winner(s) are drawn and announced in the group. This can't be undone.", confirmLabel: "End and announce", danger: true }
            : { title: "Pick one more winner?", description: "Use this when a winner didn't respond. The new winner is announced in the group.", confirmLabel: "Pick and announce" })
        if (!ok) return
        startBusy(async () => {
            const res = kind === "end" ? await endGiveawayNow(config, g.id) : await rerollGiveaway(config, g.id)
            if ("error" in res) toast.error(res.error)
            else toast.success(kind === "end" ? "Winners drawn and announced 🎉" : "New winner announced 🔁")
            onChanged()
        })
    }

    return (
        <div className={`bg-card rounded-xl border ${open ? "border-teal-300" : "border-border/60"}`}>
            <div className="flex items-center gap-2 p-3">
                <button type="button" onClick={onToggleOpen} className="p-1 text-muted-foreground" aria-label={open ? "Collapse" : "Expand"}>
                    {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                </button>
                <button type="button" onClick={onToggleOpen} className="flex-1 min-w-0 text-left">
                    <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold truncate">{g.name || g.prize || "Untitled giveaway"}</p>
                        <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground truncate">
                        {g.prize ? `🎁 ${g.prize} · ` : ""}{preview?.entries.length ?? 0} entries · {g.winners_count} winner(s) · {g.groups.length} group(s)
                    </p>
                </button>
                <Switch checked={g.enabled} onCheckedChange={v => onChange({ enabled: v })} aria-label="Enable this giveaway" />
            </div>

            {open && (
                <div className="border-t border-border/60 p-4 grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
                    <div className="space-y-4 min-w-0">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Prize">
                                <Input value={g.prize} onChange={e => onChange({ prize: e.target.value })} placeholder="e.g. ₹1000 Amazon voucher" className="h-9 text-sm" />
                            </Field>
                            <Field label="Name (only you see this)">
                                <Input value={g.name} onChange={e => onChange({ name: e.target.value })} placeholder="e.g. Diwali giveaway" className="h-9 text-sm" />
                            </Field>
                        </div>

                        <div className="space-y-2">
                            <p className="text-xs font-medium inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" />Groups</p>
                            <GroupPicker value={g.groups} onChange={groups => onChange({ groups })} />
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label={`Starts (${config.timezone})`}>
                                <Input type="datetime-local" value={g.start_at} onChange={e => onChange({ start_at: e.target.value })} className="h-9 text-sm" />
                            </Field>
                            <Field label={`Ends — winners drawn (${config.timezone})`}>
                                <Input type="datetime-local" value={g.end_at} onChange={e => onChange({ end_at: e.target.value })} className="h-9 text-sm" />
                            </Field>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-3">
                            <Field label="Entry keyword">
                                <Input value={g.keyword} onChange={e => onChange({ keyword: e.target.value })} className="h-9 text-sm font-mono" />
                            </Field>
                            <Field label="Winners">
                                <Input type="number" min={1} max={MAX_WINNERS} value={g.winners_count} onChange={e => onChange({ winners_count: Number(e.target.value) })} className="h-9 text-sm" />
                            </Field>
                            <Field label="Min. invites to enter">
                                <Input type="number" min={0} value={g.min_invites} onChange={e => onChange({ min_invites: Number(e.target.value) })} className="h-9 text-sm" />
                            </Field>
                        </div>
                        {g.min_invites > 0 && (
                            <p className="text-[11px] text-muted-foreground -mt-2">Uses counts from the Invite Tracker automation (keep it on for these groups).</p>
                        )}

                        <ToggleRow
                            label="Must react to the giveaway message"
                            hint="Members react to the start announcement, then send the keyword. Checked again at the draw, so removing the reaction drops the entry."
                            checked={g.require_reaction}
                            onChange={v => onChange({ require_reaction: v })}
                        />
                        {g.require_reaction && (
                            <div className="grid gap-3 sm:grid-cols-2 -mt-1">
                                <Field label="Required emoji (empty = any reaction)">
                                    <Input value={g.reaction_emoji} maxLength={16} onChange={e => onChange({ reaction_emoji: e.target.value })} placeholder="e.g. ❤️" className="h-9 text-sm" />
                                </Field>
                                <p className="text-[11px] text-muted-foreground self-end pb-2">Needs “Announce when the giveaway starts” on, the reaction goes on that message.</p>
                            </div>
                        )}

                        <Field label="When someone enters">
                            <div className="flex flex-wrap gap-1.5">
                                {([["react", "React ✅"], ["reply", "Reply in group"], ["none", "Nothing"]] as const).map(([v, label]) => (
                                    <button key={v} type="button" onClick={() => onChange({ ack: v })}
                                        className={`text-xs px-3 py-1.5 rounded-md border ${g.ack === v ? "bg-teal-600 text-white border-teal-600" : "border-border/60 text-muted-foreground"}`}>
                                        {label}
                                    </button>
                                ))}
                            </div>
                        </Field>

                        <details className="rounded-lg border border-border/60 p-3 group">
                            <summary className="text-xs font-medium cursor-pointer inline-flex items-center gap-1.5"><MessageSquareText className="h-3.5 w-3.5" />Messages</summary>
                            <div className="space-y-3 mt-3">
                                <ToggleRow label="Announce when the giveaway starts" checked={g.messages.start.enabled} onChange={v => setMsg({ start: { ...g.messages.start, enabled: v } })} />
                                {g.messages.start.enabled && (
                                    <Textarea value={g.messages.start.text} onChange={e => setMsg({ start: { ...g.messages.start, text: e.target.value } })} rows={5} className="text-sm rounded-lg" />
                                )}
                                {g.ack === "reply" && (
                                    <Field label="Entry reply">
                                        <Input value={g.messages.entry_reply} onChange={e => setMsg({ entry_reply: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                )}
                                {g.min_invites > 0 && (
                                    <Field label="Not eligible reply">
                                        <Input value={g.messages.not_eligible} onChange={e => setMsg({ not_eligible: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                )}
                                {g.require_reaction && (
                                    <Field label="Sent keyword without reacting">
                                        <Input value={g.messages.not_reacted} onChange={e => setMsg({ not_reacted: e.target.value })} className="h-9 text-sm" />
                                    </Field>
                                )}
                                <Field label="Winners announcement">
                                    <Textarea value={g.messages.winners} onChange={e => setMsg({ winners: e.target.value })} rows={4} className="text-sm rounded-lg" />
                                </Field>
                                <Field label="If nobody entered">
                                    <Input value={g.messages.no_entries} onChange={e => setMsg({ no_entries: e.target.value })} className="h-9 text-sm" />
                                </Field>
                                <ToggleRow label="Send winners a private message" checked={g.messages.winner_dm.enabled} onChange={v => setMsg({ winner_dm: { ...g.messages.winner_dm, enabled: v } })} />
                                {g.messages.winner_dm.enabled && (
                                    <Textarea value={g.messages.winner_dm.text} onChange={e => setMsg({ winner_dm: { ...g.messages.winner_dm, text: e.target.value } })} rows={2} className="text-sm rounded-lg" />
                                )}
                                <p className="text-[11px] text-muted-foreground">{"{{prize}} {{keyword}} {{winners_count}} {{start}} {{end}} {{winners}} {{entries}} {{name}} {{group}}"}</p>
                            </div>
                        </details>

                        <div className="flex flex-wrap gap-1">
                            <button type="button" onClick={onDuplicate} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-md hover:bg-muted">
                                <Copy className="h-3.5 w-3.5" />Duplicate
                            </button>
                            <button type="button" onClick={onRemove} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-rose-600 px-2 py-1 rounded-md hover:bg-muted">
                                <Trash2 className="h-3.5 w-3.5" />Delete
                            </button>
                        </div>
                    </div>

                    {/* live panel */}
                    <div className="space-y-3">
                        <div className="rounded-lg border border-border/60 p-3 space-y-2">
                            <p className="text-xs font-semibold inline-flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-amber-500" />Live</p>
                            {preview?.winners.length ? (
                                <div className="space-y-1">
                                    <p className="text-[11px] text-muted-foreground">Winners</p>
                                    {preview.winners.map(w => (
                                        <p key={w.id} className="text-xs font-medium">🏆 {w.name || `+${w.id.split("@")[0]}`}</p>
                                    ))}
                                </div>
                            ) : null}
                            <p className="text-[11px] text-muted-foreground">
                                {preview?.entries.length ?? 0} entries
                                {(g.require_reaction || g.min_invites > 0) && preview ? ` · ${preview.entries.filter(e => e.eligible !== false).length} eligible` : ""}
                                {g.require_reaction && preview?.reacted_only ? ` · ${preview.reacted_only} reacted, not entered` : ""}
                            </p>
                            <ul className="max-h-40 overflow-y-auto space-y-0.5">
                                {preview?.entries.slice(0, 50).map(e => (
                                    <li key={e.id} className={`text-xs truncate ${e.eligible === false ? "text-muted-foreground line-through" : ""}`} title={e.eligible === false ? "No longer meets the requirements" : undefined}>
                                        {e.name || `+${e.id.split("@")[0]}`}
                                        {g.require_reaction && <span className="ml-1">{e.reacted ? "👍" : "·"}</span>}
                                        {g.min_invites > 0 && <span className="ml-1 text-muted-foreground">({e.invites ?? 0} inv)</span>}
                                    </li>
                                ))}
                            </ul>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {preview && preview.status !== "ended" && preview.status !== "draft" && (
                                    <button type="button" onClick={() => act("end")} disabled={busy || dirty}
                                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-md border border-teal-300 text-teal-700 hover:bg-teal-50 disabled:opacity-50">
                                        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Flag className="h-3 w-3" />}End now & draw
                                    </button>
                                )}
                                {preview?.status === "ended" && (
                                    <button type="button" onClick={() => act("reroll")} disabled={busy || dirty}
                                        className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-md border border-border text-muted-foreground hover:text-foreground disabled:opacity-50">
                                        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Shuffle className="h-3 w-3" />}Reroll 1 winner
                                    </button>
                                )}
                            </div>
                            {dirty && preview && preview.status !== "draft" && <p className="text-[10px] text-muted-foreground">Save changes before drawing.</p>}
                        </div>

                        {preview && (
                            <div className="rounded-lg bg-[#ECE5DD] p-2.5 space-y-2">
                                {g.messages.start.enabled && <Bubble label="Start announcement" text={preview.messages.start} />}
                                <Bubble label="Winners announcement (sample)" text={preview.messages.winners} />
                                {g.messages.winner_dm.enabled && <Bubble label="DM to winner" text={preview.messages.winner_dm} />}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

function Bubble({ label, text }: { label: string; text: string }) {
    return (
        <div className="space-y-0.5">
            <p className="text-[10px] text-gray-500">{label}</p>
            <div className="bg-white rounded-lg rounded-tl-none px-2.5 py-1.5 shadow-sm">
                <p className="text-[12px] whitespace-pre-wrap leading-snug text-gray-800">{text}</p>
            </div>
        </div>
    )
}
