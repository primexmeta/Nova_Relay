"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { McpLimits } from "@/server/mcp/src/limits"
import { saveMcpLimitsAction } from "./actions"

const FIELDS: { key: keyof McpLimits; label: string; help: string }[] = [
  { key: "changes", label: "Changes a day, all apps", help: "Everything every connected app creates, edits or deletes together." },
  { key: "perApp", label: "Changes a day, each app", help: "What any one connected app may change on its own." },
  { key: "deletes", label: "Deletes a day", help: "Deletes also count as changes. Set 0 to stop AI apps deleting anything." },
]

const isValid = (value: string) => /^\d{1,6}$/.test(value.trim()) && Number(value) <= 100000

/** The owner's daily limits on what AI apps may change. Reads are never limited; the day is a UTC day. */
export function LimitsForm({ limits, used }: { limits: McpLimits; used: { changes: number; deletes: number } }) {
  const [stored, setStored] = useState<McpLimits>(limits)
  const [draft, setDraft] = useState<Record<keyof McpLimits, string>>({
    changes: String(limits.changes),
    perApp: String(limits.perApp),
    deletes: String(limits.deletes),
  })
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [saving, startSaving] = useTransition()

  const unchanged = FIELDS.every((f) => draft[f.key].trim() === String(stored[f.key]))
  const valid = FIELDS.every((f) => isValid(draft[f.key]))

  function save(event: React.FormEvent) {
    event.preventDefault()
    setError(null)
    setSaved(false)
    startSaving(async () => {
      const input = { changes: Number(draft.changes), perApp: Number(draft.perApp), deletes: Number(draft.deletes) }
      const result = await saveMcpLimitsAction(input).catch(() => ({ error: "Could not save the limits. Try again.", limits: undefined }))
      if (result.error || !result.limits) {
        setError(result.error ?? "Could not save the limits. Try again.")
        return
      }
      setStored(result.limits)
      setDraft({ changes: String(result.limits.changes), perApp: String(result.limits.perApp), deletes: String(result.limits.deletes) })
      setSaved(true)
    })
  }

  return (
    <form onSubmit={save} className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        {FIELDS.map((f) => (
          <div key={f.key} className="grid content-start gap-1.5">
            <Label htmlFor={`limit-${f.key}`}>{f.label}</Label>
            <Input
              id={`limit-${f.key}`}
              type="number"
              inputMode="numeric"
              min={0}
              max={100000}
              step={1}
              required
              aria-invalid={!isValid(draft[f.key]) || undefined}
              value={draft[f.key]}
              onChange={(e) => {
                setSaved(false)
                setDraft((d) => ({ ...d, [f.key]: e.target.value }))
              }}
              className="tabular-nums"
            />
            <p className="text-xs text-muted-foreground">{f.help}</p>
          </div>
        ))}
      </div>

      <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
        Used today: {used.changes} of {stored.changes} changes, {used.deletes} of {stored.deletes} deletes. The count starts again at midnight UTC.
      </p>

      {error ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}
      {saved && unchanged ? <p className="text-sm text-primary">Saved. It applies to the next change an AI app makes.</p> : null}

      <div>
        <Button type="submit" disabled={unchanged || !valid || saving} aria-busy={saving || undefined}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {saving ? "Saving" : "Save limits"}
        </Button>
        {!valid ? (
          <p role="status" className="mt-2 text-xs text-muted-foreground">
            Fill every box with a whole number from 0 to 100,000 to save.
          </p>
        ) : null}
      </div>
    </form>
  )
}
