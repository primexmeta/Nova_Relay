"use client"

import Link from "next/link"
import { ArrowLeft, Crown, Loader2, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { WorkerStatus } from "@/lib/automations/prompt-based"
import { getCatalogItem, type AutomationChannel } from "@/lib/automations/catalog"
import { AutomationIcon } from "./automation-icons"
import { WorkerStatusBadge } from "./worker-status-badge"
import { ChannelSwitch } from "./channel-switch"

type Props = {
    automationKey: string
    title: string
    subtitle: string
    pro?: boolean
    status: WorkerStatus
    enabled: boolean
    /** which connection the card runs on; defaults to the QR-linked number */
    channel?: AutomationChannel
    dirty: boolean
    saving: boolean
    /** called with the new state; a card runs on one channel at a time */
    onToggle: (enabled: boolean, channel: AutomationChannel) => void
    onSave: () => void
}

/** Back link, title, worker status, per-channel on/off switches and save button for an automation editor. */
export function EditorTopBar({ automationKey, title, subtitle, pro, status, enabled, channel = "web", dirty, saving, onToggle, onSave }: Props) {
    const channels = getCatalogItem(automationKey)?.channels ?? ["web"]
    return (
        <div className="bg-card rounded-xl border border-border/60 p-4 flex flex-wrap items-center gap-3">
            <Link href="/whatsapp/automation" className="p-1.5 rounded-md hover:bg-muted text-muted-foreground" aria-label="Back to automations">
                <ArrowLeft className="h-4 w-4" />
            </Link>
            <AutomationIcon automationKey={automationKey} />
            <div className="flex-1 min-w-[200px]">
                <div className="flex items-center gap-1.5">
                    <h1 className="text-base font-semibold">{title}</h1>
                    {pro && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            <Crown className="h-2.5 w-2.5" />PRO
                        </span>
                    )}
                </div>
                <p className="text-xs text-muted-foreground">{subtitle}</p>
            </div>
            <WorkerStatusBadge status={status} />
            <div className="flex items-center gap-2 pl-2 border-l border-border/60">
                <ChannelSwitch
                    id={automationKey}
                    enabled={enabled}
                    channel={channel}
                    channels={channels}
                    metaAvailable={!!status.meta_configured}
                    disabled={saving}
                    onChange={onToggle}
                />
            </div>
            <Button onClick={onSave} disabled={saving || !dirty} size="sm" className="gap-1.5">
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {dirty ? "Save changes" : "Saved"}
            </Button>
        </div>
    )
}
