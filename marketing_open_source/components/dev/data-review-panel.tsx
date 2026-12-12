"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { usePathname } from "next/navigation"
import { Database, Loader2, X, Check } from "lucide-react"

// Development tool: a "Data" button on every dashboard page. It opens a drawer listing every column of the tables this
// page could draw from, with real values, plus live sources (WhatsApp session state). The owner ticks what the page
// should show and approves; picks are saved to data-review/selections.json and the page is designed from them.

interface Column { name: string; type: string; nullable: boolean; comment: string | null }
interface TableInfo { table: string; comment?: string; missing?: boolean; columns: Column[]; rows: Record<string, unknown>[]; count: number }
interface Selection { fields: string[]; notes: string; approved: boolean; updatedAt: string }
interface Payload { page: { route: string; title: string } | null; tables?: TableInfo[]; live?: Record<string, unknown>; selection?: Selection | null; error?: string }

function show(v: unknown): string {
  if (v === null || v === undefined) return "—"
  if (typeof v === "object") return JSON.stringify(v)
  return String(v)
}

function flatten(prefix: string, value: unknown, out: [string, unknown][]) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    for (const [k, v] of Object.entries(value)) flatten(prefix ? `${prefix}.${k}` : k, v, out)
  } else out.push([prefix, value])
}

export function DataReviewPanel() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<Payload | null>(null)
  const [loading, setLoading] = useState(false)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState<"save" | "approve" | null>(null)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/dev/data-review?path=${encodeURIComponent(pathname)}`, { cache: "no-store" })
      const json: Payload = await res.json().catch(() => ({ page: null, error: `The server answered ${res.status} with no details. Check the terminal running npm run dev.` }))
      setData(json)
      setPicked(new Set(json.selection?.fields ?? []))
      setNotes(json.selection?.notes ?? "")
      setSavedAt(json.selection?.updatedAt ?? null)
    } catch (e) {
      setData({ page: null, error: e instanceof Error ? e.message : String(e) })
    } finally {
      setLoading(false)
    }
  }, [pathname])

  useEffect(() => {
    if (open) load()
  }, [open, load])

  const liveFields = useMemo(() => {
    const out: [string, unknown][] = []
    for (const [source, value] of Object.entries(data?.live ?? {})) flatten(source, value, out)
    return out
  }, [data])

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  async function save(approved: boolean) {
    setSaving(approved ? "approve" : "save")
    setSaveError(null)
    let json: { selection?: Selection; error?: string } = {}
    try {
      const res = await fetch("/api/dev/data-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ path: pathname, fields: [...picked], notes, approved }),
      })
      json = await res.json().catch(() => ({ error: `Save failed (${res.status})` }))
      if (!res.ok && !json.error) json.error = `Save failed (${res.status})`
    } catch (e) {
      json = { error: e instanceof Error ? e.message : String(e) }
    }
    setSaving(null)
    if (json.error) {
      setSaveError(json.error === "Unauthorized" ? "Your session ended. Sign in again, then press Approve." : json.error)
      return
    }
    if (json.selection) {
      setSavedAt(json.selection.updatedAt)
      setData((d) => (d ? { ...d, selection: json.selection } : d))
    }
  }

  const approved = data?.selection?.approved

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2.5 text-sm font-semibold text-black shadow-lg hover:bg-amber-400"
        aria-label="Open data review panel"
      >
        <Database className="h-4 w-4" /> Data
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(false)}>
          <aside
            className="flex h-full w-full max-w-3xl flex-col bg-background text-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-4 border-b border-border p-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">Data review (dev only)</p>
                <h2 className="text-lg font-bold">{data?.page?.title ?? pathname}</h2>
                <p className="text-sm text-muted-foreground">
                  Tick every value this page should show. {approved ? "Approved" : "Not approved yet"}
                  {savedAt ? ` · saved ${new Date(savedAt).toLocaleString()}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded p-1 hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="flex-1 space-y-6 overflow-y-auto p-5">
              {loading && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
              {data?.error && <p className="text-sm text-destructive">{data.error}</p>}
              {!loading && data && !data.page && !data.error && <p className="text-sm text-muted-foreground">No data sources registered for this page.</p>}

              {liveFields.length > 0 && (
                <section className="space-y-2">
                  <h3 className="font-semibold">Live (from the running WhatsApp session)</h3>
                  <table className="w-full text-sm">
                    <thead><tr className="text-muted-foreground"><th className="w-8" /><th className="text-left">Field</th><th>Current value</th></tr></thead>
                    <tbody>
                      {liveFields.map(([key, value]) => {
                        const id = `live:${key}`
                        return (
                          <tr key={id} className="border-t border-border">
                            <td><input type="checkbox" checked={picked.has(id)} onChange={() => toggle(id)} aria-label={`Show ${key}`} /></td>
                            <td className="py-1.5 font-mono text-xs">{key}</td>
                            <td className="max-w-xs truncate py-1.5 text-xs">{show(value)}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </section>
              )}

              {data?.tables?.map((t) => (
                <section key={t.table} className="space-y-2">
                  <div>
                    <h3 className="font-semibold">
                      <span className="font-mono">{t.table}</span>{" "}
                      <span className="text-sm font-normal text-muted-foreground">· {t.count} row{t.count === 1 ? "" : "s"}</span>
                    </h3>
                    {t.comment && <p className="text-xs text-muted-foreground">{t.comment}</p>}
                    {t.missing && <p className="text-xs text-destructive">Table does not exist.</p>}
                  </div>
                  {!t.missing && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-muted-foreground">
                            <th className="w-8" />
                            <th className="text-left">Column</th>
                            <th>Type</th>
                            {t.rows.map((_, i) => <th key={i}>{i === 0 ? "Latest value" : `Row ${i + 1}`}</th>)}
                            {t.rows.length === 0 && <th>Value</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {t.columns.map((c) => {
                            const id = `${t.table}.${c.name}`
                            return (
                              <tr key={id} className="border-t border-border">
                                <td><input type="checkbox" checked={picked.has(id)} onChange={() => toggle(id)} aria-label={`Show ${id}`} /></td>
                                <td className="py-1.5 font-mono text-xs" title={c.comment ?? undefined}>{c.name}</td>
                                <td className="py-1.5 text-xs text-muted-foreground">{c.type}</td>
                                {t.rows.map((r, i) => <td key={i} className="max-w-[12rem] truncate py-1.5 text-xs" title={show(r[c.name])}>{show(r[c.name])}</td>)}
                                {t.rows.length === 0 && <td className="py-1.5 text-xs text-muted-foreground">no rows yet</td>}
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}

              {data?.page && (
                <section className="space-y-2">
                  <h3 className="font-semibold">Notes for this page</h3>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={3}
                    placeholder="Anything else: counts, charts, what to hide…"
                    className="w-full rounded-md border border-input bg-background p-2 text-sm"
                  />
                </section>
              )}
            </div>

            {data?.page && (
              <footer className="flex items-center justify-between gap-3 border-t border-border p-4">
                <span className={saveError ? "text-sm text-destructive" : "text-sm text-muted-foreground"} role={saveError ? "alert" : undefined}>
                  {saveError ?? (approved ? `Approved · ${picked.size} selected` : `${picked.size} selected`)}
                </span>
                <div className="flex gap-2">
                  <button type="button" onClick={() => save(false)} disabled={saving !== null} className="rounded-md border border-border px-4 py-2 text-sm hover:bg-muted">
                    {saving === "save" ? "Saving…" : "Save draft"}
                  </button>
                  <button type="button" onClick={() => save(true)} disabled={saving !== null} className="flex items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
                    <Check className="h-4 w-4" /> {saving === "approve" ? "Saving…" : "Approve this page"}
                  </button>
                </div>
              </footer>
            )}
          </aside>
        </div>
      )}
    </>
  )
}
