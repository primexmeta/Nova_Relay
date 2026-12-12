"use client"

import { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Star, MessageSquareText, Phone, Clock3, RefreshCw, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { getFeedbackRequests, saveFeedbackRequestsAutomation } from "@/app/wa-automation-actions"
import type { FeedbackRequestsConfig, WaFeedbackRequest } from "@/lib/automations/feedback-requests"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: FeedbackRequestsConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
}

export function FeedbackRequestsEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof FeedbackRequestsConfig>(k: K, v: FeedbackRequestsConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveFeedbackRequestsAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Feedback requests ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="feedback_requests"
                title="Feedback requests"
                subtitle="Asks for a rating automatically once a support ticket is resolved — nothing to trigger, it watches ticket status"
                status={status}
                enabled={enabled}
                channel={channel}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
                <div className="space-y-4 min-w-0">
                    <Section icon={Clock3} tint="bg-sky-500/10 text-sky-600" title="Timing">
                        <Field label="Send this many hours after a ticket is marked resolved/closed">
                            <Input type="number" min={0} max={168} value={config.after_hours}
                                onChange={e => set("after_hours", Number(e.target.value))} className="h-9 text-sm w-32" />
                        </Field>
                    </Section>

                    <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Messages">
                        <Field label="Question (sent automatically)">
                            <Textarea value={config.question_message} onChange={e => set("question_message", e.target.value)} rows={3} className="text-sm rounded-lg" />
                        </Field>
                        <Field label="Thank you (sent after they reply)">
                            <Textarea value={config.thank_you_message} onChange={e => set("thank_you_message", e.target.value)} rows={2} className="text-sm rounded-lg" />
                        </Field>
                        <p className="text-[11px] text-muted-foreground">{"{{ref}}"} the ticket reference</p>
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never asked, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <FeedbackPanel />
                </div>
            </div>
        </div>
    )
}

/** Live feedback — the dashboard reads wa_feedback_requests directly. */
function FeedbackPanel() {
    const [items, setItems] = useState<WaFeedbackRequest[] | null>(null)
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => setItems(await getFeedbackRequests()))
    useEffect(load, [])

    const responded = items?.filter(i => i.rating != null) ?? []
    const average = responded.length ? (responded.reduce((s, i) => s + (i.rating ?? 0), 0) / responded.length) : null

    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 space-y-3">
            <div className="flex items-center justify-between">
                <p className="text-sm font-semibold flex items-center gap-1.5"><Star className="h-3.5 w-3.5 text-amber-500" />Feedback</p>
                <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Refresh">
                    {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                </button>
            </div>
            {average != null && (
                <p className="text-xs text-muted-foreground">Average rating: <span className="font-semibold text-foreground">{average.toFixed(1)}/5</span> ({responded.length} response{responded.length === 1 ? "" : "s"})</p>
            )}
            {items?.length === 0 && <p className="text-xs text-muted-foreground">No requests yet. They'll show up here once tickets start resolving.</p>}
            <div className="space-y-2 max-h-[560px] overflow-y-auto">
                {items?.map(i => (
                    <div key={i.id} className="rounded-lg border border-border/60 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold truncate min-w-0">{i.contact_name || i.chat_id.split("@")[0]}</p>
                            {i.rating != null ? (
                                <span className="shrink-0 text-xs font-semibold text-amber-600">{i.rating}/5 ⭐</span>
                            ) : (
                                <span className="shrink-0 text-[10px] text-muted-foreground">pending</span>
                            )}
                        </div>
                        {i.comment && <p className="text-xs text-foreground line-clamp-2">{i.comment}</p>}
                    </div>
                ))}
            </div>
        </div>
    )
}
