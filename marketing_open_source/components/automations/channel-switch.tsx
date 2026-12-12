"use client"

import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { CHANNEL_LABEL, type AutomationChannel } from "@/lib/automations/catalog"

type Props = {
    id: string
    enabled: boolean
    channel: AutomationChannel
    /** channels the card can run on; one entry renders a plain on/off switch */
    channels: AutomationChannel[]
    /** Meta connection saved in the dashboard — the Meta switch is disabled otherwise */
    metaAvailable: boolean
    disabled?: boolean
    /** turning one channel on turns the other off; turning the active one off disables the card */
    onChange: (enabled: boolean, channel: AutomationChannel) => void
    layout?: "row" | "column"
}

/**
 * One switch per channel the card supports. A card runs on exactly one channel, so the
 * switches are mutually exclusive: switching "Meta API" on switches "WhatsApp Web" off.
 */
export function ChannelSwitch({ id, enabled, channel, channels, metaAvailable, disabled, onChange, layout = "row" }: Props) {
    if (channels.length <= 1) {
        const only = channels[0] ?? "web"
        return (
            <div className="flex items-center gap-2">
                <Label htmlFor={`${id}-enabled`} className="text-xs text-muted-foreground">{enabled ? "On" : "Off"}</Label>
                <Switch id={`${id}-enabled`} checked={enabled} disabled={disabled} onCheckedChange={v => onChange(v, only)} />
            </div>
        )
    }
    return (
        <div className={`flex ${layout === "row" ? "items-center gap-3" : "flex-col items-end gap-1.5"}`}>
            {channels.map(c => {
                const on = enabled && channel === c
                const blocked = c === "meta" && !metaAvailable
                return (
                    <div key={c} className="flex items-center gap-1.5" title={blocked ? "Connect the Meta API first (button on the automation page)" : undefined}>
                        <Label htmlFor={`${id}-${c}`} className={`text-[11px] ${on ? "text-foreground font-medium" : "text-muted-foreground"}`}>
                            {CHANNEL_LABEL[c]}
                        </Label>
                        <Switch
                            id={`${id}-${c}`}
                            checked={on}
                            disabled={disabled || blocked}
                            onCheckedChange={v => onChange(v, c)}
                            className={c === "meta" ? "data-[state=checked]:bg-sky-600" : "data-[state=checked]:bg-[#128C7E]"}
                            aria-label={`${CHANNEL_LABEL[c]} ${on ? "on" : "off"}`}
                        />
                    </div>
                )
            })}
        </div>
    )
}

/** Small pill naming the channel a card is running on. */
export function ChannelBadge({ channel }: { channel: AutomationChannel }) {
    return (
        <span className={`inline-flex items-center text-[10px] font-semibold px-1.5 py-0.5 rounded-full border ${channel === "meta"
            ? "bg-sky-50 text-sky-700 border-sky-200"
            : "bg-emerald-50 text-emerald-700 border-emerald-200"}`}>
            {CHANNEL_LABEL[channel]}
        </span>
    )
}
