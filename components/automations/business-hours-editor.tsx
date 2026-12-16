"use client"

import { useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Clock, MessageSquareText, Phone } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { saveBusinessHoursAutomation } from "@/app/wa-automation-actions"
import { WEEKDAYS, type BusinessHoursConfig, type Weekday } from "@/lib/automations/business-hours"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import type { AutomationChannel } from "@/lib/automations/catalog"
import { EditorTopBar } from "./editor-top-bar"
import { Field, Section } from "./editor-ui"
import { TagInput } from "./tag-input"

type Props = {
    initialConfig: BusinessHoursConfig
    initialEnabled: boolean
    initialChannel: AutomationChannel
    status: WorkerStatus
}

const DAY_LABEL: Record<Weekday, string> = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" }
const TIMEZONES = ["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "America/New_York", "America/Los_Angeles", "Australia/Sydney", "UTC"]

export function BusinessHoursEditor({ initialConfig, initialEnabled, initialChannel, status }: Props) {
    const [config, setConfig] = useState(initialConfig)
    const [enabled, setEnabled] = useState(initialEnabled)
    const [channel, setChannel] = useState<AutomationChannel>(initialChannel)
    const [saved, setSaved] = useState(() => JSON.stringify({ c: initialConfig, e: initialEnabled, ch: initialChannel }))
    const [isPending, startTransition] = useTransition()
    const router = useRouter()

    const dirty = useMemo(() => JSON.stringify({ c: config, e: enabled, ch: channel }) !== saved, [config, enabled, channel, saved])
    const set = <K extends keyof BusinessHoursConfig>(k: K, v: BusinessHoursConfig[K]) => setConfig(c => ({ ...c, [k]: v }))
    const setDay = (day: Weekday, patch: Partial<BusinessHoursConfig["hours"][Weekday]>) =>
        setConfig(c => ({ ...c, hours: { ...c.hours, [day]: { ...c.hours[day], ...patch } } }))

    function save(nextEnabled = enabled, nextChannel = channel) {
        startTransition(async () => {
            const res = await saveBusinessHoursAutomation(config, nextEnabled, nextChannel)
            if (res.error) { toast.error(res.error); return }
            setEnabled(nextEnabled)
            setChannel(nextChannel)
            setSaved(JSON.stringify({ c: config, e: nextEnabled, ch: nextChannel }))
            toast.success(nextEnabled !== enabled || nextChannel !== channel ? `Business hours ${nextEnabled ? "enabled" : "disabled"} and saved` : res.success!)
            router.refresh()
        })
    }

    return (
        <div className="w-full space-y-4">
            <EditorTopBar
                automationKey="business_hours"
                title="Business hours"
                subtitle="Outside these hours, AI/FAQ/commands stay quiet and this sends the away message instead"
                status={status}
                enabled={enabled}
                dirty={dirty}
                saving={isPending}
                onToggle={(v, ch) => save(v, v ? ch : channel)}
                onSave={() => save()}
            />

            <div className="space-y-4">
                <Section icon={Clock} tint="bg-emerald-500/10 text-emerald-600" title="Hours" subtitle="Per day of the week, in your timezone">
                    <Field label="Timezone">
                        <Select value={config.timezone} onValueChange={v => set("timezone", v)}>
                            <SelectTrigger className="h-9 text-sm w-full sm:w-64"><SelectValue /></SelectTrigger>
                            <SelectContent>{(TIMEZONES.includes(config.timezone) ? TIMEZONES : [config.timezone, ...TIMEZONES]).map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                        </Select>
                    </Field>
                    <div className="space-y-2">
                        {WEEKDAYS.map(day => {
                            const d = config.hours[day]
                            return (
                                <div key={day} className="flex flex-wrap items-center gap-3 rounded-lg border border-border/60 px-3 py-2">
                                    <Switch checked={d.enabled} onCheckedChange={v => setDay(day, { enabled: v })} />
                                    <span className="text-xs font-medium w-20 shrink-0">{DAY_LABEL[day]}</span>
                                    {d.enabled ? (
                                        <div className="flex items-center gap-2">
                                            <Input type="time" value={d.open} onChange={e => setDay(day, { open: e.target.value })} className="h-8 text-xs w-28" />
                                            <span className="text-xs text-muted-foreground">to</span>
                                            <Input type="time" value={d.close} onChange={e => setDay(day, { close: e.target.value })} className="h-8 text-xs w-28" />
                                            {d.close && d.open && d.close <= d.open && <span className="text-xs text-muted-foreground">{d.close === d.open ? "open all day" : "next day"}</span>}
                                        </div>
                                    ) : (
                                        <span className="text-xs text-muted-foreground">Closed</span>
                                    )}
                                </div>
                            )
                        })}
                    </div>
                </Section>

                <Section icon={MessageSquareText} tint="bg-emerald-500/10 text-emerald-600" title="Away message" subtitle="{{hours}} is replaced with your open days/times">
                    <Textarea value={config.away_message} onChange={e => set("away_message", e.target.value)} rows={3} className="text-sm rounded-lg" />
                    <div className="grid gap-3 sm:grid-cols-2">
                        <Field label="Don't repeat to the same chat within (hours)">
                            <Input type="number" min={0} max={72} value={config.cooldown_hours} onChange={e => set("cooldown_hours", Number(e.target.value))} className="h-9 text-sm" />
                        </Field>
                    </div>
                </Section>

                <Section icon={Phone} tint="bg-rose-500/10 text-rose-700" title="Excluded numbers" subtitle="Always treated as open, e.g. your own team's numbers">
                    <TagInput value={config.excluded_numbers} onChange={v => set("excluded_numbers", v)} placeholder="91XXXXXXXXXX" tone="red" />
                </Section>
            </div>
        </div>
    )
}
