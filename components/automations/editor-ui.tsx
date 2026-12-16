"use client"

import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"

// Shared layout pieces for automation editor pages.

export function Section({ icon: Icon, tint, title, subtitle, children }: {
    icon: React.ComponentType<{ className?: string }>
    tint: string
    title: string
    subtitle?: string
    children: React.ReactNode
}) {
    return (
        <div className="bg-card rounded-xl border border-border/60 p-5 space-y-3">
            <div className="flex items-center gap-2.5">
                <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${tint}`}><Icon className="h-4 w-4" /></div>
                <div>
                    <h3 className="text-sm font-semibold text-foreground">{title}</h3>
                    {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
                </div>
            </div>
            {children}
        </div>
    )
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{label}</Label>
            {children}
        </div>
    )
}

export function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
    return (
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2 cursor-pointer">
            <span>
                <span className="block text-xs font-medium">{label}</span>
                {hint && <span className="block text-[11px] text-muted-foreground">{hint}</span>}
            </span>
            <Switch checked={checked} onCheckedChange={onChange} />
        </label>
    )
}
