"use client"

import { useMemo } from "react"
import { Button } from "@/components/ui/button"
import {
  CATALOGUE,
  GROUP_INFO,
  GROUPS,
  LEVEL_INFO,
  LEVELS,
  readTools,
  type McpLevel,
} from "@/lib/mcp/catalogue"

/** Adds or removes tools, keeping catalogue order. */
function toggle(value: readonly string[], names: readonly string[], on: boolean): string[] {
  const next = new Set(value)
  for (const name of names) {
    if (on) next.add(name)
    else next.delete(name)
  }
  return CATALOGUE.map((t) => t.name).filter((n) => next.has(n))
}

const PLURAL: Record<McpLevel, string> = { read: "reads", create: "creates", edit: "edits", delete: "deletes" }

/** Pill colours: deletes are amber so they are ticked on purpose. */
function chipClass(level: McpLevel | null, on: boolean): string {
  if (level === "delete") {
    return on ? "border-amber-400 bg-amber-50 text-amber-800" : "border-amber-200 text-amber-700 hover:bg-amber-50"
  }
  return on ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
}

/**
 * Picks the tools one app may use: all at once, by level across every group, a whole group, or one tool
 * at a time. Used on the Allow page and in the Edit dialog on the MCP page.
 */
export function ToolSelector({
  value,
  onChange,
  idPrefix,
}: {
  value: readonly string[]
  onChange: (tools: string[]) => void
  idPrefix: string
}) {
  const chosen = useMemo(() => new Set(value), [value])
  const all = useMemo(() => CATALOGUE.map((t) => t.name), [])
  const groups = useMemo(
    () => GROUPS.map((group) => ({ group, tools: CATALOGUE.filter((t) => t.group === group) })).filter((g) => g.tools.length > 0),
    [],
  )
  const across = LEVELS.map((level) => ({
    level,
    names: CATALOGUE.filter((t) => t.level === level).map((t) => t.name),
  })).filter((a) => a.names.length > 0)

  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => onChange([...all])}>
          Select all
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => onChange(readTools())}>
          Read only
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => onChange([])}>
          Clear
        </Button>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums" aria-live="polite">
          {value.length} of {all.length} tools
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted-foreground">Across all groups:</span>
        {across.map((a) => {
          const count = a.names.filter((n) => chosen.has(n)).length
          const on = count === a.names.length
          return (
            <button
              key={a.level}
              type="button"
              aria-pressed={on}
              title={LEVEL_INFO[a.level].description}
              onClick={() => onChange(toggle(value, a.names, !on))}
              className={`rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors ${chipClass(a.level, on)}`}
            >
              All {PLURAL[a.level]} · {count}/{a.names.length}
            </button>
          )
        })}
      </div>

      <div className="grid gap-2">
        {groups.map(({ group, tools }) => {
          const names = tools.map((t) => t.name)
          const on = names.filter((n) => chosen.has(n)).length
          const info = GROUP_INFO[group]
          const levels = LEVELS.filter((l) => tools.some((t) => t.level === l))
          const groupId = `${idPrefix}-group-${group}`
          return (
            <div key={group} className={`rounded-lg border p-3 transition-colors ${on > 0 ? "border-primary/40 bg-primary/[0.03]" : "bg-card"}`}>
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id={groupId}
                  className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#128C7E]"
                  checked={on === names.length}
                  ref={(el) => {
                    if (el) el.indeterminate = on > 0 && on < names.length
                  }}
                  onChange={(e) => onChange(toggle(value, names, e.target.checked))}
                  aria-label={`Every ${info.label} tool`}
                />
                <div className="min-w-0 flex-1">
                  <label htmlFor={groupId} className="block cursor-pointer text-sm font-medium text-foreground">
                    {info.label}
                  </label>
                  <p className="text-xs text-muted-foreground">{info.description}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {levels.map((level) => {
                      const cell = tools.filter((t) => t.level === level).map((t) => t.name)
                      const count = cell.filter((n) => chosen.has(n)).length
                      const full = count === cell.length
                      return (
                        <button
                          key={level}
                          type="button"
                          aria-pressed={full}
                          title={LEVEL_INFO[level].description}
                          onClick={() => onChange(toggle(value, cell, !full))}
                          className={`rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors ${chipClass(level, full)}`}
                        >
                          {LEVEL_INFO[level].label.toLowerCase()} · {count}/{cell.length}
                        </button>
                      )
                    })}
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">
                      {on} of {names.length} selected. Show tools
                    </summary>
                    <ul className="mt-2 grid gap-2">
                      {tools.map((t) => {
                        const id = `${idPrefix}-tool-${t.name}`
                        return (
                          <li key={t.name} className="flex items-start gap-2">
                            <input
                              type="checkbox"
                              id={id}
                              className="mt-1 h-3.5 w-3.5 shrink-0 cursor-pointer accent-[#128C7E]"
                              checked={chosen.has(t.name)}
                              onChange={(e) => onChange(toggle(value, [t.name], e.target.checked))}
                            />
                            <label htmlFor={id} className="min-w-0 cursor-pointer text-sm">
                              <span className="font-medium text-foreground">{t.title}</span>
                              <span
                                className={`ml-2 text-[11px] ${t.level === "delete" ? "font-medium text-amber-700" : "text-muted-foreground"}`}
                              >
                                {LEVEL_INFO[t.level].label.toLowerCase()}
                              </span>
                              <span className="block text-xs text-muted-foreground">{t.summary}</span>
                              <code className="block break-all font-mono text-[11px] text-muted-foreground/80">{t.name}</code>
                            </label>
                          </li>
                        )
                      })}
                    </ul>
                  </details>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
