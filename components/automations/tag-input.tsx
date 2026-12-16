"use client"

import { useState } from "react"
import { Plus, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

type Props = {
    value: string[]
    onChange: (next: string[]) => void
    placeholder?: string
    emptyText?: string
    tone?: "neutral" | "green" | "red"
}

const TONES = {
    neutral: "bg-muted text-foreground border-border",
    green: "bg-emerald-50 text-emerald-700 border-emerald-200",
    red: "bg-rose-50 text-rose-700 border-rose-200",
}

/** Type + Enter (or comma) to add; paste a comma/newline separated list to add many. */
export function TagInput({ value, onChange, placeholder, emptyText, tone = "neutral" }: Props) {
    const [draft, setDraft] = useState("")

    function add(raw: string) {
        const parts = raw.split(/[,\n]/).map(s => s.trim()).filter(Boolean)
        const next = [...value]
        for (const p of parts) if (!next.some(v => v.toLowerCase() === p.toLowerCase())) next.push(p)
        onChange(next)
        setDraft("")
    }

    return (
        <div className="space-y-2">
            <div className="flex gap-2">
                <Input
                    value={draft}
                    onChange={e => e.target.value.includes(",") ? add(e.target.value) : setDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(draft) } }}
                    onPaste={e => {
                        const text = e.clipboardData.getData("text")
                        if (/[,\n]/.test(text)) { e.preventDefault(); add(text) }
                    }}
                    placeholder={placeholder}
                    className="h-9 text-sm"
                />
                <Button type="button" size="sm" variant="outline" onClick={() => add(draft)} className="shrink-0 gap-1 h-9">
                    <Plus className="h-3.5 w-3.5" />Add
                </Button>
            </div>
            <div className="flex flex-wrap gap-1.5 min-h-[24px]">
                {value.map(t => (
                    <span key={t} className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-md border ${TONES[tone]}`}>
                        {t}
                        <button type="button" onClick={() => onChange(value.filter(x => x !== t))} aria-label={`Remove ${t}`}>
                            <X className="h-3 w-3" />
                        </button>
                    </span>
                ))}
                {!value.length && emptyText && <p className="text-xs text-muted-foreground italic">{emptyText}</p>}
            </div>
        </div>
    )
}
