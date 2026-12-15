"use client"

import { useState } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { answerConsent } from "./actions"

const SCOPES = [
  { id: "read", label: "Read", hint: "Look at chats, contacts, campaigns, logs and settings." },
  { id: "write", label: "Write", hint: "Change things and send WhatsApp messages." },
  { id: "admin", label: "Admin", hint: "Delete, block, leave groups, disconnect WhatsApp and change settings." },
] as const

export function ConsentForm({ requestId }: { requestId: string }) {
  // read + write by default; admin only when the owner ticks it
  const [scopes, setScopes] = useState<string[]>(["read", "write"])
  const [pending, setPending] = useState<"approve" | "deny" | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function answer(approve: boolean) {
    setPending(approve ? "approve" : "deny")
    setError(null)
    const result = await answerConsent(requestId, approve, scopes).catch(() => ({ error: "Could not save your answer. Try again.", redirectTo: undefined }))
    if (result.redirectTo) {
      window.location.assign(result.redirectTo)
      return
    }
    setError(result.error ?? "Something went wrong.")
    setPending(null)
  }

  return (
    <div className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-2 text-sm font-medium text-foreground">Allow this app to</legend>
        {SCOPES.map((s) => (
          <label key={s.id} htmlFor={`scope-${s.id}`} className="flex cursor-pointer items-start gap-3 rounded-lg border border-border px-3 py-2.5">
            <Checkbox
              id={`scope-${s.id}`}
              className="mt-0.5"
              checked={scopes.includes(s.id)}
              onCheckedChange={(v) => setScopes((cur) => (v ? [...new Set([...cur, s.id])] : cur.filter((x) => x !== s.id)))}
            />
            <span>
              <span className="block text-sm font-medium text-foreground">{s.label}</span>
              <span className="block text-xs text-muted-foreground">{s.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="flex gap-3">
        <Button type="button" variant="outline" className="h-11 flex-1" disabled={pending !== null} onClick={() => answer(false)}>
          {pending === "deny" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Deny
        </Button>
        <Button type="button" className="h-11 flex-1" disabled={pending !== null || scopes.length === 0} onClick={() => answer(true)}>
          {pending === "approve" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          Approve
        </Button>
      </div>
    </div>
  )
}
