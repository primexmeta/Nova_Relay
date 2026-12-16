"use client"

import { useMemo, useState } from "react"
import { Loader2, Minus, Plus, ShieldCheck } from "lucide-react"
import { GROUP_ICON, ToolSelector } from "@/components/mcp/tool-selector"
import { Button } from "@/components/ui/button"
import { CATALOGUE, GROUP_INFO, GROUPS, LEVEL_INFO, LEVELS, readTools, toolInfo } from "@/lib/mcp/catalogue"

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))
const inOrder = (names: Iterable<string>) => {
  const set = new Set(names)
  return CATALOGUE.map((t) => t.name).filter((n) => set.has(n))
}

/**
 * Choose the tools one AI app may use. Used twice: as the Tools then Review steps of the Allow page
 * (`wizard`), and as one screen in the Edit dialog on the MCP page (`page`). The server keeps only known
 * tool names, so this is the convenience, not the check.
 */
export function ConnectionEditor({
  appName,
  initial,
  layout,
  submitLabel,
  isUpdate,
  onSubmit,
  onCancel,
}: {
  appName: string
  /** Current tools; null on a first connection, which starts with every read tool. */
  initial: string[] | null
  layout: "wizard" | "page"
  submitLabel: string
  isUpdate: boolean
  onSubmit: (tools: string[]) => Promise<{ error?: string } | void>
  onCancel?: () => void | Promise<{ error?: string } | void>
}) {
  const start = useMemo(() => inOrder(initial ?? readTools()), [initial])
  const [tools, setTools] = useState<string[]>(start)
  const [step, setStep] = useState<1 | 2>(1)
  const [pending, setPending] = useState<"submit" | "cancel" | null>(null)
  const [error, setError] = useState<string | null>(null)

  const dirty = !sameSet(start, tools)
  const problem = tools.length === 0 ? "Pick at least one tool." : null
  const why = problem ?? (layout === "page" && !dirty ? "No changes to save." : null)
  const submitDisabled = Boolean(why) || pending !== null

  const before = useMemo(() => new Set(initial ?? []), [initial])
  const added = isUpdate ? tools.filter((n) => !before.has(n)) : []
  const removed = isUpdate ? inOrder([...before].filter((n) => !tools.includes(n))) : []

  async function submit() {
    setPending("submit")
    setError(null)
    try {
      const result = await onSubmit(tools)
      if (result && result.error) setError(result.error)
    } catch {
      setError("Could not save. Try again.")
    }
    setPending(null)
  }

  async function cancel() {
    if (!onCancel) return
    setPending("cancel")
    setError(null)
    try {
      const result = await onCancel()
      if (result && result.error) setError(result.error)
    } catch {
      setError("Could not send your answer. Try again.")
    }
    setPending(null)
  }

  const picked = new Set(tools)
  const review = (
    <section className="grid gap-3" aria-labelledby="ce-review">
      <h3 id="ce-review" className="text-sm font-semibold text-foreground">
        {isUpdate ? "What changes" : "What you are allowing"}
      </h3>
      <div className="flex flex-wrap gap-2 text-xs">
        {LEVELS.map((l) => {
          const n = CATALOGUE.filter((t) => t.level === l && picked.has(t.name)).length
          return (
            <span
              key={l}
              className={`rounded-full border px-2.5 py-1 tabular-nums ${
                n === 0
                  ? "border-dashed text-muted-foreground"
                  : l === "delete"
                    ? "border-amber-400 bg-amber-50 font-medium text-amber-800 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200"
                    : "border-primary/50 bg-primary/10 font-medium text-primary"
              }`}
            >
              {n} {LEVEL_INFO[l].label.toLowerCase()}
            </span>
          )
        })}
        <span className="ml-auto self-center text-muted-foreground tabular-nums">{tools.length} tools in total</span>
      </div>
      <ul className={`grid gap-2 ${layout === "wizard" ? "sm:grid-cols-2" : ""}`}>
        {GROUPS.map((group) => {
          const inGroup = CATALOGUE.filter((t) => t.group === group && picked.has(t.name))
          if (inGroup.length === 0) return null
          const total = CATALOGUE.filter((t) => t.group === group).length
          const parts = LEVELS.map((l) => ({ l, n: inGroup.filter((t) => t.level === l).length })).filter((p) => p.n > 0)
          const Icon = GROUP_ICON[group]
          return (
            <li key={group} className="flex items-center gap-3 rounded-xl border bg-card p-3 text-sm">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">{GROUP_INFO[group].label}</span>
                <span className="block text-xs text-muted-foreground">
                  {parts.map((p, i) => (
                    <span key={p.l} className={p.l === "delete" ? "font-medium text-amber-700 dark:text-amber-300" : undefined}>
                      {i > 0 ? ", " : ""}
                      {p.n} {LEVEL_INFO[p.l].label.toLowerCase()}
                    </span>
                  ))}
                </span>
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {inGroup.length}/{total}
              </span>
            </li>
          )
        })}
      </ul>

      {isUpdate && (added.length > 0 || removed.length > 0) ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {added.length > 0 ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-500/30 dark:bg-emerald-500/10">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                <Plus className="h-3.5 w-3.5" aria-hidden /> Adds {added.length}
              </p>
              <ul className="grid gap-0.5 text-xs text-emerald-900 dark:text-emerald-100">
                {added.map((n) => (
                  <li key={n}>{toolInfo(n)?.title ?? n}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {removed.length > 0 ? (
            <div className="rounded-lg border border-border bg-muted/40 p-3">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Minus className="h-3.5 w-3.5" aria-hidden /> Removes {removed.length}
              </p>
              <ul className="grid gap-0.5 text-xs text-muted-foreground">
                {removed.map((n) => (
                  <li key={n}>{toolInfo(n)?.title ?? n}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : isUpdate ? (
        <p className="text-xs text-muted-foreground">Same tools as now.</p>
      ) : null}

      <p className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
        <ShieldCheck className="mt-px size-4 shrink-0 text-primary" aria-hidden />
        {appName} can use only these tools. Every change it makes is logged and counts against the daily limits on the MCP page. You can change
        or revoke this there any time.
      </p>
    </section>
  )

  const selector = (
    <section className="grid min-w-0 gap-3" aria-labelledby="ce-tools">
      <h3 id="ce-tools" className="text-sm font-semibold text-foreground">
        What can {appName} do?
      </h3>
      <ToolSelector value={tools} onChange={setTools} idPrefix={layout === "wizard" ? "consent" : "edit"} wide={layout === "wizard"} />
    </section>
  )

  const stepper =
    layout === "wizard" ? (
      <ol className="flex items-center gap-2 text-xs text-muted-foreground" aria-label="Steps">
        {(["Tools", "Review"] as const).map((label, i) => {
          const n = (i + 1) as 1 | 2
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full border text-[11px] ${
                  step === n ? "border-primary bg-primary text-primary-foreground" : step > n ? "border-primary/50 text-primary" : ""
                }`}
              >
                {step > n ? "✓" : n}
              </span>
              <span className={step === n ? "text-foreground" : ""}>{label}</span>
              {n < 2 ? <span className="h-px w-6 bg-border" aria-hidden /> : null}
            </li>
          )
        })}
      </ol>
    ) : null

  return (
    <div className="grid min-w-0 gap-5">
      {stepper}
      {layout === "wizard" ? (step === 1 ? selector : review) : selector}

      {error ? (
        <div role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      <div
        className={`flex flex-wrap items-center gap-2 border-t pt-4 ${
          layout === "wizard" ? "sticky bottom-0 z-10 -mx-5 -mb-5 bg-card/95 px-5 pb-5 backdrop-blur sm:-mx-8 sm:-mb-8 sm:px-8 sm:pb-6" : ""
        }`}
      >
        {layout === "wizard" && step > 1 ? (
          <Button type="button" variant="ghost" disabled={pending !== null} onClick={() => setStep(1)}>
            Back
          </Button>
        ) : onCancel ? (
          <Button type="button" variant="outline" disabled={pending !== null} onClick={cancel}>
            {pending === "cancel" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Cancel
          </Button>
        ) : null}
        <span className="flex-1" />
        {why ? (
          <span className="text-xs text-muted-foreground">{why}</span>
        ) : layout === "wizard" ? (
          <span className="text-xs text-muted-foreground tabular-nums">{tools.length} tools selected</span>
        ) : null}
        {layout === "wizard" && step === 1 ? (
          <Button type="button" disabled={Boolean(problem)} onClick={() => { setStep(2); window.scrollTo({ top: 0, behavior: "smooth" }) }}>
            Review

          </Button>
        ) : (
          <Button type="button" disabled={submitDisabled} onClick={submit}>
            {pending === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {submitLabel}
          </Button>
        )}
      </div>
    </div>
  )
}
