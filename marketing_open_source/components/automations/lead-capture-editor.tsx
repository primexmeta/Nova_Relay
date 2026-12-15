"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import Link from "next/link"
import { Filter, MessageSquareText, Phone, RefreshCw, Loader2, UserRound, AlertTriangle, Clock3 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getLeads, saveLeadCaptureAutomation, setLeadStatus } from "@/app/wa-automation-actions"
import type { LeadCaptureConfig, WaLead } from "@/lib/automations/lead-capture"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: LeadCaptureConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    /** whether Prompt-based automation's business_name/system_prompt is filled in — that's what this reads to judge "is this a real lead" and what the need actually is */
    businessProfileSet: boolean
}

const STATUS_TONE: Record<WaLead["status"], string> = {
    new: "bg-sky-50 text-sky-700 border-sky-200",
    qualified: "bg-teal-50 text-teal-700 border-teal-200",
    contacted: "bg-amber-50 text-amber-700 border-amber-200",
    won: "bg-emerald-50 text-emerald-700 border-emerald-200",
    lost: "bg-muted text-muted-foreground border-border",
}

export function LeadCaptureEditor({ initialConfig, initialEnabled, initialChannel, status, businessProfileSet }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof LeadCaptureConfig>(k: K, v: LeadCaptureConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const patchFollowup = (v: Partial<LeadCaptureConfig["followup"]>) => setConfig(c => ({ ...c, followup: { ...c.followup, ...v } }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveLeadCaptureAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Lead capture ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="lead_capture"
                title="Lead capture"
                subtitle="Reads every conversation in the background and builds a lead list — it never sends a reply"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            {!businessProfileSet && (
                <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs text-amber-900">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                        No business description is set yet, so this can only judge &quot;is this a real lead&quot; from the message alone — it&apos;ll be more accurate once you{" "}
                        <Link href="/whatsapp/automation/prompt_based" className="font-medium underline underline-offset-2">describe your business in Prompt-based automation</Link>, even if you don&apos;t turn that automation on.
                    </span>
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Filter} tint="bg-emerald-500/10 text-emerald-600" title="When to pay attention" subtitle="Every message costs one AI call — scope it down if most chats aren't sales leads">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Trigger">
                                <Select value={config.trigger} onValueChange={v => set("trigger", v as LeadCaptureConfig["trigger"])}>
                                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="always">Every message</SelectItem>
                                        <SelectItem value="keywords">Only if a keyword matches</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>
                        {config.trigger === "keywords" && (
                            <Field label="Keywords (any message containing one of these triggers capture)">
                                <TagInput value={config.trigger_keywords} onChange={v => set("trigger_keywords", v)} placeholder="price, quote, interested…" />
                            </Field>
                        )}
                    </Section>

                    <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Additional notes" subtitle="Optional — on top of your Prompt-based automation's business description above, anything specific to what counts as a lead here">
                        <Textarea value={config.business_context} onChange={e => set("business_context", e.target.value)}
                            placeholder="e.g. Only count enquiries over ₹50,000 as qualified." rows={3} className="text-sm rounded-lg" />
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never captured, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>

                    <Section icon={Clock3} tint="bg-sky-500/10 text-sky-600" title="Follow-up" subtitle="A one-time nudge for leads that have gone quiet — never sent twice to the same lead">
                        <ToggleRow label="Send a follow-up message" checked={config.followup.enabled} onChange={v => patchFollowup({ enabled: v })} />
                        {config.followup.enabled && (
                            <>
                                <Field label="Send after this many hours with no update">
                                    <Input type="number" min={1} max={720} value={config.followup.after_hours}
                                        onChange={e => patchFollowup({ after_hours: Number(e.target.value) })} className="h-9 text-sm w-32" />
                                </Field>
                                <Field label="Message">
                                    <Textarea value={config.followup.message} onChange={e => patchFollowup({ message: e.target.value })} rows={3} className="text-sm rounded-lg" />
                                </Field>
                                <p className="text-[11px] text-muted-foreground">{"{{name}}"} the lead&apos;s name · {"{{need}}"} what they asked about</p>
                            </>
                        )}
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <LeadsPanel />
                </div>
            </div>
        </div>
    )
}

/** Live captured leads, refreshed on demand — the dashboard reads wa_leads directly. */
function LeadsPanel() {
    const [leads, setLeads] = useState<WaLead[] | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => setLeads(await getLeads()))
    useEffect(load, [])

    function changeStatus(lead: WaLead, status: WaLead["status"]) {
        startTransition(async () => {
            const res = await setLeadStatus(lead.id, status)
            if (res.error) { toast.error(res.error); return }
            setLeads(prev => prev?.map(l => l.id === lead.id ? { ...l, status } : l) ?? null)
        })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">Captured leads</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {leads?.length === 0 && <p className="text-xs text-muted-foreground">No leads captured yet. They&apos;ll show up here as conversations come in.</p>}
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
                {leads?.map(lead => (
                    <div key={lead.id} className="rounded-lg border border-border/60 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold truncate flex items-center gap-1.5 min-w-0">
                                <UserRound className="h-3 w-3 shrink-0 text-muted-foreground" />
                                <span className="truncate">{lead.name || lead.contact_name || lead.chat_id.split("@")[0]}</span>
                            </p>
                            <Select value={lead.status} onValueChange={v => changeStatus(lead, v as WaLead["status"])}>
                                <SelectTrigger className={`h-6 text-[10px] px-2 rounded-full border shrink-0 ${STATUS_TONE[lead.status]}`}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {(["new", "qualified", "contacted", "won", "lost"] as const).map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        {(lead.email || lead.company) && (
                            <p className="text-[11px] text-muted-foreground truncate">{[lead.email, lead.company].filter(Boolean).join(" · ")}</p>
                        )}
                        {lead.need && <p className="text-xs text-foreground line-clamp-2">{lead.need}</p>}
                        {lead.followup_sent_at && (
                            <p className="text-[10px] text-sky-700 flex items-center gap-1"><Clock3 className="h-2.5 w-2.5" />Followed up {new Date(lead.followup_sent_at).toLocaleDateString()}</p>
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}
