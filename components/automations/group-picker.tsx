"use client"

import { useEffect, useState, useTransition } from "react"
import { RefreshCw, Users, X, Check, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input"
import { listWhatsAppGroups } from "@/app/wa-automation-actions"

type Group = { id: string; name: string }

type Props = {
    value: Group[]
    onChange: (groups: Group[]) => void
    /** shown when nothing is selected, e.g. "All groups" */
    emptyLabel?: string
}

/** Pick WhatsApp groups from the connected number (via the worker). */
export function GroupPicker({ value, onChange, emptyLabel = "No groups selected" }: Props) {
    const [groups, setGroups] = useState<Group[] | null>(null)
    const [error, setError] = useState<string | null>(null)
    const [query, setQuery] = useState("")
    const [isPending, startTransition] = useTransition()

    const load = () => startTransition(async () => {
        const res = await listWhatsAppGroups()
        if ("error" in res) { setError(res.error); return }
        setError(null)
        setGroups(res.groups)
    })

    useEffect(load, [])

    const selected = new Set(value.map(g => g.id))
    const toggle = (g: Group) => onChange(selected.has(g.id) ? value.filter(v => v.id !== g.id) : [...value, g])
    const shown = (groups ?? []).filter(g => g.name?.toLowerCase().includes(query.toLowerCase()))

    return (
        <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                {value.length === 0 && <span className="text-xs text-muted-foreground italic">{emptyLabel}</span>}
                {value.map(g => (
                    <span key={g.id} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border bg-sky-50 text-sky-700 border-sky-200">
                        <Users className="h-3 w-3" />{g.name || g.id}
                        <button type="button" onClick={() => toggle(g)} aria-label={`Remove ${g.name}`}><X className="h-3 w-3" /></button>
                    </span>
                ))}
            </div>

            <div className="rounded-lg border border-border/60">
                <div className="flex items-center gap-2 p-2 border-b border-border/60">
                    <Input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search groups…" className="h-8 text-sm" />
                    <button type="button" onClick={load} disabled={isPending} className="p-1.5 text-muted-foreground hover:text-foreground" title="Reload groups">
                        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    </button>
                </div>
                <div className="max-h-48 overflow-y-auto p-1">
                    {error && <p className="text-xs text-rose-600 p-2">Couldn&apos;t load groups — {error.replace(/[.\s]+$/, "")}. Connect WhatsApp and reload.</p>}
                    {!error && groups && shown.length === 0 && <p className="text-xs text-muted-foreground p-2">No groups found.</p>}
                    {!error && !groups && <p className="text-xs text-muted-foreground p-2">Loading groups…</p>}
                    {shown.map(g => (
                        <button key={g.id} type="button" onClick={() => toggle(g)}
                            className="w-full flex items-center gap-2 text-left text-sm px-2 py-1.5 rounded-md hover:bg-muted">
                            <span className={`h-4 w-4 rounded border flex items-center justify-center ${selected.has(g.id) ? "bg-teal-600 border-teal-600 text-white" : "border-border"}`}>
                                {selected.has(g.id) && <Check className="h-3 w-3" />}
                            </span>
                            <span className="truncate">{g.name || g.id}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    )
}
