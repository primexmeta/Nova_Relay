"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Languages, Users2, Phone } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { saveAutoTranslationAutomation, type RecentReply } from "@/app/wa-automation-actions"
import type { AutoTranslationConfig, AutoTranslationScope } from "@/lib/automations/auto-translation"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"
import { RecentReplies } from "./recent-replies"

type Props = {
    initialConfig: AutoTranslationConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
    recentReplies: RecentReply[]
}

const SCOPE_LABEL: Record<AutoTranslationScope, string> = { dms: "Direct messages only", groups: "Groups only", both: "Both" }

export function AutoTranslationEditor({ initialConfig, initialEnabled, initialChannel, status, recentReplies }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof AutoTranslationConfig>(k: K, v: AutoTranslationConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveAutoTranslationAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Auto translation ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="auto_translation"
                title="Auto translation"
                subtitle="Translates incoming messages that aren't already in your target language — nothing to trigger, it watches every message"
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
                    <Section icon={Languages} tint="bg-sky-500/10 text-sky-600" title="Target language" subtitle="Any message not already in this language gets a translated reply underneath it">
                        <Field label="Translate into">
                            <Input value={config.target_language} onChange={e => set("target_language", e.target.value)} placeholder="English" className="h-9 text-sm w-56" />
                        </Field>
                    </Section>

                    <Section icon={Users2} tint="bg-violet-500/10 text-violet-600" title="Where it runs">
                        <Field label="Scope">
                            <Select value={config.scope} onValueChange={v => set("scope", v as AutoTranslationScope)}>
                                <SelectTrigger className="h-9 text-sm w-56"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {(["both", "dms", "groups"] as const).map(s => <SelectItem key={s} value={s}>{SCOPE_LABEL[s]}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </Field>
                        <p className="text-[11px] text-muted-foreground">Groups only translate on the WhatsApp Web channel — the Meta API doesn't support groups.</p>
                    </Section>

                    <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never translated, e.g. your own team's numbers">
                        <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                    </Section>
                </div>

                <div className="lg:sticky lg:top-4">
                    <RecentReplies replies={recentReplies} emptyText="No translations sent yet. They'll show up here once a non-target-language message comes in." />
                </div>
            </div>
        </div>
    )
}
