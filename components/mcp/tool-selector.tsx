"use client"

import { useMemo } from "react"
import {
  BarChart3,
  Bot,
  ChevronDown,
  Eye,
  FileText,
  ListChecks,
  Megaphone,
  MessageCircle,
  MessagesSquare,
  Pencil,
  Plug,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react"
import {
  CATALOGUE,
  GROUP_INFO,
  GROUPS,
  LEVEL_INFO,
  LEVELS,
  readTools,
  type McpGroup,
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

export const GROUP_ICON: Record<McpGroup, LucideIcon> = {
  chats: MessagesSquare,
  messages: MessageCircle,
  groups: UsersRound,
  contacts: Users,
  templates: FileText,
  campaigns: Megaphone,
  automations: Bot,
  automation_lists: ListChecks,
  logs: BarChart3,
  settings: Settings2,
  connection: Plug,
}

const PLURAL: Record<McpLevel, string> = { read: "reads", create: "creates", edit: "edits", delete: "deletes" }

/** Pill colours: deletes are amber so they are ticked on purpose. */
function chipClass(level: McpLevel | null, on: boolean): string {
  if (level === "delete") {
    return on
      ? "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/60 dark:bg-amber-500/15 dark:text-amber-200"
      : "border-amber-200 text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:text-amber-300 dark:hover:bg-amber-500/10"
  }
  return on ? "border-primary/60 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
}

const sameSet = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x))

/**
 * Picks the tools one app may use: a preset (read only, read and write, everything), by level across every
 * group, a whole group, or one tool at a time. Used on the Allow page (`wide`: two columns) and in the Edit
 * dialog on the MCP page.
 */
export function ToolSelector({
  value,
  onChange,
  idPrefix,
  wide = false,
}: {
  value: readonly string[]
  onChange: (tools: string[]) => void
  idPrefix: string
  wide?: boolean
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

  const presets = useMemo(() => {
    const reads = readTools()
    const noDeletes = CATALOGUE.filter((t) => t.level !== "delete").map((t) => t.name)
    return [
      { key: "read", icon: Eye, title: "Read only", note: `Looks, changes nothing · ${reads.length} tools`, tools: reads },
      { key: "write", icon: Pencil, title: "Read and write", note: `Also sends and changes; no deletes · ${noDeletes.length} tools`, tools: noDeletes },
      { key: "all", icon: ShieldAlert, title: "Everything", note: `Includes deleting · ${all.length} tools`, tools: all },
    ]
  }, [all])
  const activePreset = presets.find((p) => sameSet(p.tools, value))?.key ?? (value.length ? "custom" : null)

  return (
    <div className="grid min-w-0 gap-4">
      <div className={`grid gap-2 ${wide ? "sm:grid-cols-4" : "grid-cols-2"}`} aria-label="Access">
        {presets.map((p) => {
          const on = activePreset === p.key
          const Icon = p.icon
          return (
            <button
              key={p.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange([...p.tools])}
              className={`flex items-start gap-2.5 rounded-xl border p-3 text-left transition-colors ${
                on ? "border-primary bg-primary/[0.07] ring-1 ring-primary/40" : "border-border bg-card hover:border-primary/40 hover:bg-muted/50"
              }`}
            >
              <span
                className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg ${
                  p.key === "all" ? "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" : "bg-primary/10 text-primary"
                }`}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{p.title}</span>
                <span className="block text-[11px] leading-snug text-muted-foreground">{p.note}</span>
              </span>
            </button>
          )
        })}
        <div
          className={`flex items-start gap-2.5 rounded-xl border border-dashed p-3 ${
            activePreset === "custom" ? "border-primary bg-primary/[0.07] ring-1 ring-primary/40" : "border-border"
          }`}
        >
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <SlidersHorizontal className="size-4" aria-hidden />
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Custom</span>
            <span className="block text-[11px] leading-snug text-muted-foreground">Pick by group or tool below</span>
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/50 px-3 py-2">
        <span className="mr-1 text-xs font-medium text-muted-foreground">By kind:</span>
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
        <button
          type="button"
          onClick={() => onChange([])}
          className="ml-auto text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Clear
        </button>
        <span className="text-xs font-medium text-foreground tabular-nums" aria-live="polite">
          {value.length} of {all.length}
        </span>
      </div>

      <div className={`grid items-start gap-2 ${wide ? "sm:grid-cols-2" : ""}`}>
        {groups.map(({ group, tools }) => {
          const names = tools.map((t) => t.name)
          const on = names.filter((n) => chosen.has(n)).length
          const info = GROUP_INFO[group]
          const Icon = GROUP_ICON[group]
          const levels = LEVELS.filter((l) => tools.some((t) => t.level === l))
          const groupId = `${idPrefix}-group-${group}`
          return (
            <div
              key={group}
              className={`rounded-xl border p-3 transition-colors ${on > 0 ? "border-primary/40 bg-primary/[0.04]" : "border-border bg-card"}`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg ${on > 0 ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"}`}
                >
                  <Icon className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-2">
                    <label htmlFor={groupId} className="min-w-0 flex-1 cursor-pointer">
                      <span className="block text-sm font-semibold text-foreground">{info.label}</span>
                      <span className="block text-xs leading-snug text-muted-foreground">{info.description}</span>
                    </label>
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
                  </div>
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
                          className={`rounded-full border px-2 py-0.5 text-[11px] tabular-nums transition-colors ${chipClass(level, full)}`}
                        >
                          {LEVEL_INFO[level].label.toLowerCase()} {count}/{cell.length}
                        </button>
                      )
                    })}
                  </div>
                  <details className="group/tools mt-2">
                    <summary className="flex cursor-pointer list-none items-center gap-1 text-xs text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
                      <ChevronDown className="size-3.5 transition-transform group-open/tools:rotate-180" aria-hidden />
                      {on} of {names.length} tools
                    </summary>
                    <ul className="mt-2 grid gap-2 border-t pt-2">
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
                                className={`ml-2 text-[11px] ${t.level === "delete" ? "font-medium text-amber-700 dark:text-amber-300" : "text-muted-foreground"}`}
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
