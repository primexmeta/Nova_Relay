"use client"

import { useState } from "react"
import { Check, Copy } from "lucide-react"

/** A read-only box with a Copy button: the MCP URL, a command, a config snippet. */
export function CopyBox({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex min-w-0 items-stretch gap-2">
      <code
        className="min-w-0 flex-1 overflow-x-auto whitespace-pre rounded-lg border bg-muted/40 px-3 py-2.5 font-mono text-xs leading-relaxed sm:text-sm"
        aria-label={label}
      >
        {value}
      </code>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 1800)
          } catch {
            /* clipboard blocked: the text is on screen to select by hand */
          }
        }}
        className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border bg-background px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"
        aria-label={`Copy ${label}`}
      >
        {copied ? <Check className="h-4 w-4 text-primary" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  )
}
