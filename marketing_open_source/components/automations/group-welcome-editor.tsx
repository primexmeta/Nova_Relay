"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Users, MessageSquareText, Phone } from "lucide-react"
import { Textarea } from "@/components/ui/textarea"
import { saveGroupWelcome } from "@/app/wa-automation-actions"
import type { GroupWelcomeConfig } from "@/lib/automations/group-welcome"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { EditorTopBar } from "./editor-top-bar"
import { Section } from "./editor-ui"
import { TagInput } from "./tag-input"
import { GroupPicker } from "./group-picker"

type Props = { initialConfig: GroupWelcomeConfig; initialEnabled: boolean; status: WorkerStatus }

export function GroupWelcomeEditor({ initialConfig, initialEnabled, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled }) !== saved, [config, enabled, saved])
    const set = <K extends keyof GroupWelcomeConfig>(k: K, v: GroupWelcomeConfig[K]) => setConfig(c => ({ ...c, [k]: v }))

    function save(nextEnabled = enabled) {
        startTransition(async () => {
            const res = await saveGroupWelcome(config, nextEnabled)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setSaved(JSON.stringify({ c: config, e: nextEnabled }))
            toast.success(nextEnabled !== enabled ? `Group welcome ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="group_welcome"
                title="Group welcome"
                subtitle="Greets whoever just joined, however they joined — link or added"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={v => save(v)}
                onSave={() => save()}
            />

            <div className="space-y-4">
                <Section icon={Users} tint="bg-emerald-500/10 text-emerald-600" title="Groups" subtitle="Which groups to welcome new members in. Leave empty to welcome in every group this number is in.">
                    <GroupPicker value={config.groups} onChange={g => set("groups", g)} emptyLabel="All groups" />
                </Section>

                <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Welcome message">
                    <Textarea value={config.welcome_message} onChange={e => set("welcome_message", e.target.value)} rows={3} className="text-sm rounded-lg" />
                    <p className="text-[11px] text-muted-foreground">{"{{member}}"} mentions the new member · {"{{group}}"} the group name</p>
                </Section>

                <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Never welcomed, e.g. staff or bot accounts">
                    <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                </Section>
            </div>
        </div>
    )
}
