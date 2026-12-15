"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Filter, Workflow, Phone, Plus, Trash2, ChevronUp, ChevronDown, Clock3, RefreshCw, Loader2, Ban } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { getDripEnrollments, saveDripCampaignsAutomation, stopDripEnrollment } from "@/app/wa-automation-actions"
import { newDripStep, type DripCampaignsConfig, type DripStep, type WaDripEnrollment } from "@/lib/automations/drip-campaigns"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: DripCampaignsConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
}

export function DripCampaignsEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof DripCampaignsConfig>(k: K, v: DripCampaignsConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveDripCampaignsAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Drip campaigns ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    function updateStep(id: string, patch: Partial<DripStep>) {
        setConfig(c => ({ ...c, steps: c.steps.map(s => (s.id === id ? { ...s, ...patch } : s)) }))
    }

    function addStep() {
        setConfig(c => ({ ...c, steps: [...c.steps, newDripStep()] }))
    }

    function removeStep(id: string) {
        setConfig(c => ({ ...c, steps: c.steps.filter(s => s.id !== id) }))
    }

    function moveStep(index: number, dir: -1 | 1) {
        setConfig(c => {
            const steps = [...c.steps]
            const j = index + dir
            if (j < 0 || j >= steps.length) return c
            ;[steps[index], steps[j]] = [steps[j]!, steps[index]!]
            return { ...c, steps }
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="drip_campaigns"
                title="Drip campaigns"
                subtitle="Enrolls a contact once, then nurtures them with a timed message sequence — a true per-contact drip, not a broadcast"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Filter} tint="bg-emerald-500/10 text-emerald-600" title="Enrollment trigger" subtitle="A chat is enrolled the first time it matches — never re-enrolled after">
                        <Field label="Trigger">
                            <Select value={config.trigger} onValueChange={v => set("trigger", v as DripCampaignsConfig["trigger"])}>
                                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="always">Every message</SelectItem>
                                    <SelectItem value="keywords">Only if a keyword matches</SelectItem>
                                </SelectContent>
                            </Select>
                        </Field>
                        {config.trigger === "keywords" && (
                            <Field label="Keywords (any message containing one of these enrolls the contact)">
                                <TagInput value={config.trigger_keywords} onChange={v => set("trigger_keywords", v)} placeholder="info, pricing, interested…" />
                            </Field>
                        )}
                    </Section>

                    <Section icon={Workflow} tint="bg-teal-500/10 text-teal-600" title="Sequence" subtitle="Each step sends this many hours after the previous one (or after enrollment, for the first step)">
                        {config.steps.length === 0 && (
                            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">No steps yet — add the first message below.</div>
                        )}
                        <div className="space-y-2">
                            {config.steps.map((step, i) => (
                                <div key={step.id} className="rounded-lg border border-border/60 p-3 space-y-2">
                                    <div className="flex items-center gap-2">
                                        <span className="shrink-0 h-5 w-5 rounded-full bg-teal-100 text-teal-700 text-[11px] font-semibold flex items-center justify-center">{i + 1}</span>
                                        <Field label={i === 0 ? "Delay after enrollment (hours)" : "Delay after previous step (hours)"}>
                                            <Input type="number" min={0} max={8760} value={step.delay_hours}
                                                onChange={e => updateStep(step.id, { delay_hours: Number(e.target.value) })} className="h-8 text-sm w-28" />
                                        </Field>
                                        <div className="flex-1" />
                                        <button type="button" onClick={() => moveStep(i, -1)} disabled={i === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move up">
                                            <ChevronUp className="h-4 w-4" />
                                        </button>
                                        <button type="button" onClick={() => moveStep(i, 1)} disabled={i === config.steps.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move down">
                                            <ChevronDown className="h-4 w-4" />
                                        </button>
                                        <button type="button" onClick={() => removeStep(step.id)} className="p-1 text-muted-foreground hover:text-rose-600" title="Remove step">
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <Textarea value={step.message} onChange={e => updateStep(step.id, { message: e.target.value })} rows={2}
                                        placeholder="Message for this step…" className="text-sm rounded-lg" />
                                </div>
                            ))}
                        </div>
                        <button type="button" onClick={addStep}
                            className="w-full inline-flex items-center justify-center gap-1.5 text-sm font-medium rounded-xl border border-dashed border-border py-2.5 text-muted-foreground hover:text-teal-700 hover:border-teal-300 bg-card">
                            <Plus className="h-4 w-4" />Add step
                        </button>
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never enrolled, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <EnrollmentsPanel />
                </div>
            </div>
        </div>
    )
}

/** Live enrollments — the dashboard reads wa_drip_enrollments directly. */
function EnrollmentsPanel() {
    const [items, setItems] = useState<WaDripEnrollment[] | null>(null)
    const [isPending, startTransition] = useTransition()
    const [stoppingId, setStoppingId] = useState<string | null>(null)

    const load = () => startTransition(async () => setItems(await getDripEnrollments()))
    useEffect(load, [])

    function stop(id: string) {
        setStoppingId(id)
        startTransition(async () => {
            const res = await stopDripEnrollment(id)
            if (res.error) toast.error(res.error)
            setItems(cur => cur?.map(i => (i.id === id ? { ...i, status: "stopped" } : i)) ?? null)
            setStoppingId(null)
        })
    }

    const active = items?.filter(i => i.status === "active").length ?? 0

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold flex items-center gap-1.5"><Workflow className="h-3.5 w-3.5 text-teal-600" />Enrollments</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {items && <p className="text-xs text-muted-foreground">{active} active of {items.length} total</p>}
            {items?.length === 0 && <p className="text-xs text-muted-foreground">No one enrolled yet. They&apos;ll show up here once the trigger matches.</p>}
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
                {items?.map(i => (
                    <div key={i.id} className="rounded-lg border border-border/60 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold truncate min-w-0">{i.contact_name || i.chat_id.split("@")[0]}</p>
                            <span className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                i.status === "active" ? "bg-emerald-100 text-emerald-700" : i.status === "completed" ? "bg-sky-100 text-sky-700" : "bg-muted text-muted-foreground"
                            }`}>{i.status}</span>
                        </div>
                        <p className="text-[11px] text-muted-foreground">Step {i.current_step + 1}{i.status === "active" && (
                            <> · <Clock3 className="h-3 w-3 inline -mt-0.5" /> next {new Date(i.next_send_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</>
                        )}</p>
                        {i.status === "active" && (
                            <button type="button" onClick={() => stop(i.id)} disabled={stoppingId === i.id}
                                className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-rose-600 px-1.5 py-0.5 rounded hover:bg-muted">
                                {stoppingId === i.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <Ban className="h-3 w-3" />}Stop
                            </button>
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}
