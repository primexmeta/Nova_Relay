"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { UserX, MessageSquareText, Phone } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { saveReEngagementAutomation, type RecentReply } from "@/app/wa-automation-actions"
import type { ReEngagementConfig } from "@/lib/automations/re-engagement"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"
import { RecentReplies } from "./recent-replies"

type Props = {
    initialConfig: ReEngagementConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    recentReplies: RecentReply[]
}

export function ReEngagementEditor({ initialConfig, initialEnabled, initialChannel, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof ReEngagementConfig>(k: K, v: ReEngagementConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveReEngagementAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Re-engagement ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="re_engagement"
                title="Re-engagement (win-back)"
                subtitle="Checks once a day for contacts who've gone quiet and sends each one a single message — never twice within the cooldown window"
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
                    <Section icon={UserX} tint="bg-amber-500/10 text-amber-600" title="Dormancy" subtitle="Based on each contact's last inbound WhatsApp message">
                        <div className="grid gap-3 sm:grid-cols-2">
                            <Field label="Consider dormant after (days)">
                                <Input type="number" min={1} max={365} value={config.inactive_after_days}
                                    onChange={e => set("inactive_after_days", Number(e.target.value))} className="h-9 text-sm" />
                            </Field>
                            <Field label="Don't message the same contact again for (days)">
                                <Input type="number" min={1} max={730} value={config.cooldown_days}
                                    onChange={e => set("cooldown_days", Number(e.target.value))} className="h-9 text-sm" />
                            </Field>
                        </div>
                    </Section>

                    <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Message">
                        <Field label="Sent once per dormant contact">
                            <Textarea value={config.message} onChange={e => set("message", e.target.value)} rows={3} className="text-sm rounded-lg" />
                        </Field>
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never messaged, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <RecentReplies replies={recentReplies} emptyText="No win-back messages sent yet. The daily scan checks for dormant contacts automatically." />
                </div>
            </div>
        </div>
    )
}
