import { CATALOGUE, GROUP_INFO, GROUPS, LEVEL_INFO, LEVELS, type McpLevel } from "@/lib/mcp/catalogue"

const BADGE: Record<McpLevel, string> = {
  read: "bg-muted text-muted-foreground",
  create: "bg-primary/10 text-primary",
  edit: "bg-sky-50 text-sky-700",
  delete: "bg-amber-100 text-amber-800",
}

/** Every tool on /mcp, by group: title, name, level and a one-line summary. */
export function ToolList() {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {LEVELS.map((l) => (
          <span key={l}>
            <span className={`mr-1.5 rounded px-1.5 py-0.5 text-[11px] font-medium ${BADGE[l]}`}>{LEVEL_INFO[l].label.toLowerCase()}</span>
            {LEVEL_INFO[l].description}
          </span>
        ))}
      </div>
      {GROUPS.map((group) => {
        const tools = CATALOGUE.filter((t) => t.group === group)
        if (tools.length === 0) return null
        const counts = LEVELS.map((l) => ({ l, n: tools.filter((t) => t.level === l).length })).filter((c) => c.n > 0)
        return (
          <details key={group} className="group rounded-lg border bg-card">
            <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 p-3">
              <span className="text-sm font-medium text-foreground">{GROUP_INFO[group].label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {tools.length} tools · {counts.map((c) => `${c.n} ${LEVEL_INFO[c.l].label.toLowerCase()}`).join(", ")}
              </span>
              <span className="w-full text-xs text-muted-foreground">{GROUP_INFO[group].description}</span>
            </summary>
            <ul className="grid gap-1.5 border-t p-3 sm:grid-cols-2">
              {tools.map((t) => (
                <li key={t.name} className="min-w-0 rounded-md border bg-background px-2.5 py-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-foreground">{t.title}</span>
                    <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${BADGE[t.level]}`}>{LEVEL_INFO[t.level].label.toLowerCase()}</span>
                  </div>
                  <code className="block break-all font-mono text-[11px] text-muted-foreground">{t.name}</code>
                  <p className="text-xs text-muted-foreground">{t.summary}</p>
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </div>
  )
}
