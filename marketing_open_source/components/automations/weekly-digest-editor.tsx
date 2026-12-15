"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Phone, CalendarClock, ListChecks } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { saveWeeklyDigestAutomation } from "@/app/wa-automation-actions"
import type { WeeklyDigestConfig } from "@/lib/automations/weekly-digest"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section, ToggleRow } from "./editor-ui"
import { SchedulePicker } from "./schedule-picker"

const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

type Props = {
    initialConfig: WeeklyDigestConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
}

export function WeeklyDigestEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof WeeklyDigestConfig>(k: K, v: WeeklyDigestConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const setSection = (k: keyof WeeklyDigestConfig["sections"], v: boolean) => setConfig(c => ({ ...c, sections: { ...c.sections, [k]: v } }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveWeeklyDigestAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Weekly digest ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="weekly_digest"
                title="Weekly digest"
                subtitle="One scheduled message summarizing the week's leads, bookings, tickets and sentiment — not tied to any chat"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            <div className="space-y-4">
                <Section icon={Phone} tint="bg-sky-500/10 text-sky-600" title="Recipient" subtitle="Who gets the digest — e.g. your own number, or a staff member's">
                    <Field label="WhatsApp number">
                        <Input value={config.recipient} onChange={e => set("recipient", e.target.value)} placeholder="91XXXXXXXXXX" className="h-9 text-sm w-56" />
                    </Field>
                </Section>

                <Section icon={CalendarClock} tint="bg-teal-500/10 text-teal-600" title="Schedule">
                    <div className="grid gap-3 sm:grid-cols-2 mb-1">
                        <Field label="Timezone">
                            <Select value={config.timezone} onValueChange={v => set("timezone", v)}>
                                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                                <SelectContent>{TIMEZONES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                            </Select>
                        </Field>
                    </div>
                    <SchedulePicker schedule={config.schedule} timezone={config.timezone} onChange={schedule => set("schedule", schedule)} />
                </Section>

                <Section icon={ListChecks} tint="bg-emerald-500/10 text-emerald-600" title="Sections" subtitle="What to include, scoped to the last 7 days">
                    <div className="grid gap-2 sm:grid-cols-2">
                        <ToggleRow label="Leads" hint="New leads captured" checked={config.sections.leads} onChange={v => setSection("leads", v)} />
                        <ToggleRow label="Bookings" hint="Booking requests" checked={config.sections.bookings} onChange={v => setSection("bookings", v)} />
                        <ToggleRow label="Support tickets" hint="Opened + resolved" checked={config.sections.tickets} onChange={v => setSection("tickets", v)} />
                        <ToggleRow label="Sentiment" hint="Positive / neutral / negative" checked={config.sections.sentiment} onChange={v => setSection("sentiment", v)} />
                    </div>
                </Section>
            </div>
        </div>
    )
}
