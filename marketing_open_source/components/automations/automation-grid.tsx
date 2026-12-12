"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChevronRight, Crown, Clock } from "lucide-react"
import { AUTOMATION_CATALOG, type AutomationCatalogItem } from "@/lib/automations/catalog"
import { setAutomationEnabled, type AutomationSummary } from "@/app/wa-automation-actions"
import { AutomationIcon } from "./automation-icons"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"

const FILTERS = ["All", "AI", "Replies", "Groups", "Engagement"] as const

export function AutomationGrid({ summaries }: { summaries: AutomationSummary[] }) {
    const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All")
    const byKey = new Map(summaries.map(s => [s.key, s]))
    const items = AUTOMATION_CATALOG.filter(a => filter === "All" || a.category === filter)
    const activeCount = AUTOMATION_CATALOG.filter(a => a.status === "ready" && byKey.get(a.key)?.enabled).length

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                    {FILTERS.map(f => (
                        <button
                            key={f}
                            onClick={() => setFilter(f)}
                            className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${filter === f
                                ? "bg-foreground text-background border-foreground"
                                : "bg-card text-muted-foreground border-border/60 hover:text-foreground"}`}
                        >
                            {f}
                        </button>
                    ))}
                </div>
                <p className="text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">{activeCount}</span> active · {AUTOMATION_CATALOG.length} automations
                </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {items.map(item => (
                    <AutomationCard
                        key={item.key}
                        item={item}
                        enabled={!!byKey.get(item.key)?.enabled}
                    />
                ))}
            </div>
        </div>
    )
}

function AutomationCard({ item, enabled }: { item: AutomationCatalogItem; enabled: boolean }) {
    const [on, setOn] = useState(enabled)
    const [isPending, startTransition] = useTransition()
    const router = useRouter()
    const ready = item.status === "ready"

    function toggle(next: boolean) {
        const prev = on
        setOn(next)
        startTransition(async () => {
            const res = await setAutomationEnabled(item.key, next, next ? "web" : undefined)
            if (res.error) { setOn(prev); toast.error(res.error) }
            else { toast.success(res.success!); router.refresh() }
        })
    }

    return (
        <Link
            href={`/whatsapp/automation/${item.key}`}
            className="group relative bg-card rounded-xl border border-border/60 p-4 flex flex-col gap-3 transition-all hover:border-teal-300 hover:shadow-sm"
        >
            <div className="flex items-start gap-3">
                <AutomationIcon automationKey={item.key} />
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-sm font-semibold text-foreground leading-tight">{item.title}</h3>
                        {item.tier === "pro" && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                <Crown className="h-2.5 w-2.5" />PRO
                            </span>
                        )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.description}</p>
                </div>
                {ready && (
                    // the switches must not trigger the card link
                    <div className="flex items-center gap-2" onClick={e => { e.preventDefault(); e.stopPropagation() }}>
                        <Label htmlFor={`card-${item.key}-enabled`} className="text-xs text-muted-foreground">{on ? "On" : "Off"}</Label>
                        <Switch id={`card-${item.key}-enabled`} checked={on} disabled={isPending} onCheckedChange={toggle} />
                    </div>
                )}
            </div>

            <div className="flex items-center justify-between mt-auto pt-2 border-t border-border/40">
                {ready ? (
                    <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium ${on ? "text-emerald-600" : "text-muted-foreground"}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${on ? "bg-emerald-500" : "bg-muted-foreground/40"}`} />
                        {on ? "Active" : "Off"}
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                        <Clock className="h-3 w-3" />Coming soon
                    </span>
                )}
                <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-teal-600 opacity-80 group-hover:opacity-100">
                    {ready ? "Configure" : "Preview features"}<ChevronRight className="h-3 w-3" />
                </span>
            </div>
        </Link>
    )
}
