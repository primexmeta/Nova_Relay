"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import Link from "next/link"
import { LifeBuoy, MessageSquareText, Phone, Filter, RefreshCw, Loader2, AlertTriangle } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getSupportTickets, saveSupportTicketsAutomation, setSupportTicketStatus } from "@/app/wa-automation-actions"
import type { SupportTicketsConfig, WaSupportTicket } from "@/lib/automations/support-tickets"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: SupportTicketsConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    businessProfileSet: boolean
}

const STATUS_TONE: Record<WaSupportTicket["status"], string> = {
    open: "bg-sky-50 text-sky-700 border-sky-200",
    in_progress: "bg-amber-50 text-amber-700 border-amber-200",
    resolved: "bg-emerald-50 text-emerald-700 border-emerald-200",
    closed: "bg-muted text-muted-foreground border-border",
}

export function SupportTicketsEditor({ initialConfig, initialEnabled, initialChannel, status, businessProfileSet }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof SupportTicketsConfig>(k: K, v: SupportTicketsConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveSupportTicketsAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Support tickets ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="support_tickets"
                title="Support tickets"
                subtitle="Spots complaints, asks for detail if too vague, logs a ticket with a reference"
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
                        No business description is set yet, so this can only judge &quot;is this a real issue&quot; from the message alone — it&apos;ll be more accurate once you{" "}
                        <Link href="/whatsapp/automation/prompt_based" className="font-medium underline underline-offset-2">describe your business in Prompt-based automation</Link>, even if you don&apos;t turn that automation on.
                    </span>
                </div>
            )}

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Filter} tint="bg-emerald-500/10 text-emerald-600" title="When to pay attention">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Trigger">
                                <Select value={config.trigger} onValueChange={v => set("trigger", v as SupportTicketsConfig["trigger"])}>
                                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="keywords">Only if a keyword matches</SelectItem>
                                        <SelectItem value="always">Every message</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Field>
                        </div>
                        {config.trigger === "keywords" && (
                            <Field label="Keywords">
                                <TagInput value={config.trigger_keywords} onChange={v => set("trigger_keywords", v)} placeholder="issue, problem, refund…" />
                            </Field>
                        )}
                    </Section>

                    <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Messages">
                        <Field label="Ask for detail (sent when the report is too vague to act on)">
                            <Textarea value={config.ask_details_message} onChange={e => set("ask_details_message", e.target.value)} rows={2} className="text-sm rounded-lg" />
                        </Field>
                        <Field label="Confirmation (sent once a ticket is logged)">
                            <Textarea value={config.confirmation_message} onChange={e => set("confirmation_message", e.target.value)} rows={2} className="text-sm rounded-lg" />
                        </Field>
                        <p className="text-[11px] text-muted-foreground">{"{{name}}"} · {"{{ref}}"} the ticket reference</p>
                    </Section>

                    <Section icon={MessageSquareText} tint="bg-teal-500/10 text-teal-600" title="Additional notes" subtitle="Optional — on top of your Prompt-based automation's business description above">
                        <Textarea value={config.business_context} onChange={e => set("business_context", e.target.value)} rows={2} className="text-sm rounded-lg" />
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never triggers a ticket, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <TicketsPanel />
                </div>
            </div>
        </div>
    )
}

/** Live tickets — the dashboard reads wa_support_tickets directly. */
function TicketsPanel() {
    const [tickets, setTickets] = useState<WaSupportTicket[] | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => setTickets(await getSupportTickets()))
    useEffect(load, [])

    function changeStatus(t: WaSupportTicket, status: WaSupportTicket["status"]) {
        startTransition(async () => {
            const res = await setSupportTicketStatus(t.id, status)
            if (res.error) { toast.error(res.error); return }
            setTickets(prev => prev?.map(x => x.id === t.id ? { ...x, status } : x) ?? null)
        })
    }

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold flex items-center gap-1.5"><LifeBuoy className="h-3.5 w-3.5 text-rose-600" />Tickets</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {tickets?.length === 0 && <p className="text-xs text-muted-foreground">No tickets yet. They&apos;ll show up here as issues come in.</p>}
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
                {tickets?.map(t => (
                    <div key={t.id} className="rounded-lg border border-border/60 p-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-mono font-semibold truncate min-w-0">{t.ref}</p>
                            <Select value={t.status} onValueChange={v => changeStatus(t, v as WaSupportTicket["status"])}>
                                <SelectTrigger className={`h-6 text-[10px] px-2 rounded-full border shrink-0 ${STATUS_TONE[t.status]}`}><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {(["open", "in_progress", "resolved", "closed"] as const).map(s => <SelectItem key={s} value={s} className="text-xs">{s.replace("_", " ")}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">{t.contact_name || t.chat_id.split("@")[0]}{t.order_reference ? ` · order ${t.order_reference}` : ""}</p>
                        {t.issue_summary && <p className="text-xs text-foreground line-clamp-2">{t.issue_summary}</p>}
                    </div>
                ))}
            </div>
        </div>
    )
}
