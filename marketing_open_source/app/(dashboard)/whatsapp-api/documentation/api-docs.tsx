"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, ChevronLeft, ChevronRight, Copy, Menu, Search, X } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import type { Field, RouteDoc } from "@/lib/openapi/routes"
import type { RouteExample } from "@/lib/openapi/examples"
import { ApiSwitch } from "../api-tabs"

type Guide = { id: string; title: string }
type ErrorRow = { status: number; body: string; when: string }

export interface ApiDocsProps {
  base: string
  tags: { name: string; description: string }[]
  routes: RouteDoc[]
  examples: Record<string, RouteExample>
  authText: string[]
  rateLimitText: string[]
  errors: ErrorRow[]
  legacyErrorText: string
}

const GUIDES: Guide[] = [
  { id: "introduction", title: "Introduction" },
  { id: "authentication", title: "Authentication" },
  { id: "errors", title: "Errors" },
  { id: "rate-limits", title: "Rate limits" },
]

const METHOD_STYLE: Record<RouteDoc["method"], string> = {
  GET: "bg-sky-100 text-sky-800",
  POST: "bg-emerald-100 text-emerald-800",
  PUT: "bg-amber-100 text-amber-800",
  PATCH: "bg-violet-100 text-violet-800",
  DELETE: "bg-red-100 text-red-800",
}

const idOf = (r: RouteDoc) => `${r.method}-${r.path}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")
const keyOf = (r: RouteDoc) => `${r.method} ${r.path}`

function MethodPill({ method, small }: { method: RouteDoc["method"]; small?: boolean }) {
  return (
    <span className={`inline-flex shrink-0 justify-center rounded font-mono font-semibold ${METHOD_STYLE[method]} ${small ? "w-12 px-1 py-px text-[10px]" : "px-2 py-0.5 text-xs"}`}>
      {method === "DELETE" && small ? "DEL" : method}
    </span>
  )
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setDone(true)
          setTimeout(() => setDone(false), 1500)
        })
      }}
      className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs text-slate-300 hover:bg-white/10 hover:text-white"
      aria-label="Copy"
    >
      {done ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      {done ? "Copied" : "Copy"}
    </button>
  )
}

function CodePanel({ title, code, right }: { title: string; code: string; right?: React.ReactNode }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-3 py-1.5">
        <span className="min-w-0 truncate text-xs font-medium text-slate-300" title={title}>{title}</span>
        <div className="flex items-center gap-1">
          {right}
          <CopyButton text={code} />
        </div>
      </div>
      <pre className="max-h-[480px] overflow-auto p-3 text-[12.5px] leading-relaxed text-slate-100">{code || "(no body)"}</pre>
    </div>
  )
}

function FieldTable({ title, fields }: { title: string; fields: Field[] }) {
  return (
    <section className="min-w-0">
      <h3 className="mb-2 text-sm font-semibold text-foreground">{title}</h3>
      <div className="overflow-x-auto rounded-lg border">
        <Table className="text-sm">
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Required</TableHead>
              <TableHead>Description</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {fields.map((f) => (
              <TableRow key={f.name}>
                <TableCell className="font-mono text-[13px]">{f.name}</TableCell>
                <TableCell className="text-muted-foreground">{f.type}</TableCell>
                <TableCell>{f.required ? <span className="font-medium text-red-600">Yes</span> : <span className="text-muted-foreground">No</span>}</TableCell>
                <TableCell className="whitespace-normal text-muted-foreground">{f.description ?? "-"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </section>
  )
}

function statusTone(status: number) {
  if (status < 300) return "text-emerald-400"
  if (status < 500) return "text-amber-400"
  return "text-red-400"
}

function Endpoint({ r, ex, base }: { r: RouteDoc; ex?: RouteExample; base: string }) {
  const responses = ex?.responses?.length ? ex.responses : r.example ? [{ status: 200, when: "Success", body: r.example }] : []
  const [pick, setPick] = useState(0)
  useEffect(() => setPick(0), [r])
  const current = responses[Math.min(pick, Math.max(responses.length - 1, 0))]

  const pathParams = [...r.path.matchAll(/:([A-Za-z_]+)/g)].map((m) => m[1])
  let url = r.path
  for (const p of pathParams) url = url.replace(`:${p}`, ex?.params?.[p] ?? `<${p}>`)
  if (ex?.query) url += `?${ex.query}`
  const isJson = r.body?.length && r.bodyType !== "multipart"
  const curl = [
    `curl -X ${r.method} "${base}${url}"`,
    r.scope ? `  -H "x-api-key: YOUR_API_KEY"` : "",
    isJson ? `  -H "Content-Type: application/json"` : "",
    isJson ? `  -d '${ex?.request ?? "{}"}'` : "",
    r.bodyType === "multipart" ? (r.body ?? []).map((f) => `  -F "${f.name}=${f.type === "file" ? "@file.png" : "..."}"`).join(" \\\n") : "",
  ]
    .filter(Boolean)
    .join(" \\\n")

  return (
    <article className="min-w-0">
      <p className="text-xs font-medium uppercase tracking-wide text-primary">{r.tag}</p>
      <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{r.summary}</h1>
      <div className="mt-3 flex min-w-0 items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
        <MethodPill method={r.method} />
        <code className="min-w-0 break-all font-mono text-sm text-foreground">{r.path}</code>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full border bg-background px-2.5 py-0.5 text-muted-foreground">
          {!r.scope ? "No key needed" : r.publicKey ? "API key or public key" : "API key"}
        </span>
        {r.sends && <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-amber-800">Sends on WhatsApp</span>}
        {r.deletes && <span className="rounded-full border border-red-300 bg-red-50 px-2.5 py-0.5 text-red-700">Cannot be undone</span>}
        {r.costsAi && <span className="rounded-full border border-violet-300 bg-violet-50 px-2.5 py-0.5 text-violet-700">Calls a paid AI model</span>}
      </div>
      {r.notes && <p className="mt-4 max-w-3xl text-sm leading-relaxed text-muted-foreground">{r.notes}</p>}

      <div className="mt-6 grid min-w-0 gap-6 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-6">
          {pathParams.length > 0 && <FieldTable title="Path parameters" fields={pathParams.map((p) => ({ name: p, type: "string", required: true, description: p === "id" ? "The record's id" : undefined }))} />}
          {r.query?.length ? <FieldTable title="Query parameters" fields={r.query} /> : null}
          {r.body?.length ? <FieldTable title={r.bodyType === "multipart" ? "Body (multipart/form-data)" : "Body (JSON)"} fields={r.body} /> : null}
          {!pathParams.length && !r.query?.length && !r.body?.length && <p className="text-sm text-muted-foreground">This request takes no parameters.</p>}

          {responses.length > 0 && (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-foreground">Responses</h3>
              <div className="overflow-x-auto rounded-lg border">
                <Table className="text-sm">
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {responses.map((x, i) => (
                      <TableRow key={i} className={`cursor-pointer ${i === pick ? "bg-primary/10 hover:bg-primary/10" : ""}`} onClick={() => setPick(i)} aria-selected={i === pick}>
                        <TableCell className="whitespace-normal">{x.when}</TableCell>
                        <TableCell>
                          <span className={`rounded px-1.5 py-0.5 font-mono text-xs font-semibold ${x.status < 300 ? "bg-emerald-100 text-emerald-800" : x.status < 500 ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-800"}`}>{x.status}</span>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">Pick a row to see that response. Every route can also answer 401 (no or wrong key), 429 (rate limited) and 500. See Errors.</p>
            </section>
          )}
        </div>

        <div className="min-w-0 space-y-4 2xl:sticky 2xl:top-16 2xl:self-start">
          <CodePanel title="Request" code={curl} />
          {current && (
            <div className="min-w-0">
              <CodePanel title={`Response: ${current.when}`} code={current.body} right={<span className={`font-mono text-xs font-semibold ${statusTone(current.status)}`}>{current.status}</span>} />
              
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

function GuidePage({ id, props, onOpen }: { id: string; props: ApiDocsProps; onOpen: (id: string) => void }) {
  const { base, tags, routes } = props
  if (id === "authentication") {
    return (
      <article className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Authentication</h1>
        {props.authText.map((t) => (
          <p key={t} className="text-sm leading-relaxed text-muted-foreground">{t}</p>
        ))}
        <CodePanel title="Example" code={`curl "${base}/v1/me" \\\n  -H "x-api-key: YOUR_API_KEY"`} />
        <p className="text-sm text-muted-foreground">
          Routes that take the public key:{" "}
          {routes.filter((r) => r.publicKey).map((r, i, all) => (
            <span key={keyOf(r)}>
              <button type="button" className="font-mono text-[13px] text-primary hover:underline" onClick={() => onOpen(idOf(r))}>{r.method} {r.path}</button>
              {i < all.length - 1 ? ", " : "."}
            </span>
          ))}
        </p>
      </article>
    )
  }
  if (id === "errors") {
    return (
      <article className="max-w-4xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Errors</h1>
        <p className="text-sm text-muted-foreground">
          Errors come back as JSON with a short code and a sentence: <code className="rounded bg-muted px-1.5 py-0.5 text-[13px]">{`{ "error": "<code>", "message": "<what went wrong>" }`}</code>. Each endpoint page lists the errors that endpoint can give; these apply everywhere.
        </p>
        <div className="space-y-3">
          {props.errors.map((e) => (
            <div key={e.status} className="rounded-lg border bg-card p-4">
              <div className="flex items-center gap-2">
                <span className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-800">{e.status}</span>
                <span className="text-sm text-foreground">{e.when}</span>
              </div>
              <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all rounded bg-slate-950 p-3 text-xs text-slate-100">{e.body}</pre>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{props.legacyErrorText}</p>
      </article>
    )
  }
  if (id === "rate-limits") {
    return (
      <article className="max-w-3xl space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Rate limits</h1>
        <ul className="list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          {props.rateLimitText.map((t) => <li key={t}>{t}</li>)}
        </ul>
        <p className="text-sm text-muted-foreground">Over a limit the answer is 429 with a <code className="rounded bg-muted px-1 text-[13px]">Retry-After</code> header saying how many seconds to wait.</p>
      </article>
    )
  }
  return (
    <article className="max-w-4xl space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Nova Relay API</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Send WhatsApp messages and work with your contacts, templates, campaigns, inbox and automations from your own code. {routes.length} endpoints, all JSON over HTTPS. Pick one from the list to see its request, response and errors.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">Base URL</p>
          <code className="mt-1 block break-all font-mono text-sm">{base}</code>
        </div>
        <div className="rounded-lg border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">OpenAPI file</p>
          <a href={`${base}/v1/openapi.json`} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-sm text-primary hover:underline">{base}/v1/openapi.json</a>
        </div>
      </div>
      <CodePanel title="Your first call" code={`curl "${base}/v1/me" \\\n  -H "x-api-key: YOUR_API_KEY"`} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {tags.map((t) => {
          const list = routes.filter((r) => r.tag === t.name)
          return (
            <button key={t.name} type="button" onClick={() => onOpen(idOf(list[0]))} className="rounded-lg border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5">
              <p className="font-medium text-foreground">{t.name} <span className="text-xs font-normal text-muted-foreground">{list.length}</span></p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{t.description}</p>
            </button>
          )
        })}
      </div>
    </article>
  )
}

/** API reference: a sidebar of endpoints grouped by area, and one page per endpoint. The open page lives in the URL hash. */
export function ApiDocs(props: ApiDocsProps) {
  const { tags, routes, examples, base } = props
  const [open, setOpen] = useState("introduction")
  const [q, setQ] = useState("")
  const [menu, setMenu] = useState(false)

  const order = useMemo(() => [...GUIDES.map((g) => g.id), ...tags.flatMap((t) => routes.filter((r) => r.tag === t.name).map(idOf))], [tags, routes])

  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(window.location.hash.slice(1))
      if (h && order.includes(h)) setOpen(h)
    }
    read()
    window.addEventListener("hashchange", read)
    return () => window.removeEventListener("hashchange", read)
  }, [order])

  const go = (id: string) => {
    setOpen(id)
    setMenu(false)
    history.replaceState(null, "", `#${id}`)
    window.scrollTo({ top: 0 })
  }

  const needle = q.trim().toLowerCase()
  const match = (r: RouteDoc) => !needle || `${r.method} ${r.path} ${r.summary}`.toLowerCase().includes(needle)
  const route = routes.find((r) => idOf(r) === open)
  const at = order.indexOf(open)
  const label = (id: string) => GUIDES.find((g) => g.id === id)?.title ?? routes.find((r) => idOf(r) === id)?.summary ?? ""

  const nav = (
    <nav aria-label="API reference" className="space-y-5 text-sm">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search endpoints"
          aria-label="Search endpoints"
          className="h-9 w-full rounded-md border bg-background pl-8 pr-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        />
      </div>
      {!needle && (
        <div>
          <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Getting started</p>
          {GUIDES.map((g) => (
            <button key={g.id} type="button" onClick={() => go(g.id)} className={`block w-full rounded-md px-2 py-1.5 text-left ${open === g.id ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-muted"}`}>
              {g.title}
            </button>
          ))}
        </div>
      )}
      {tags.map((t) => {
        const list = routes.filter((r) => r.tag === t.name && match(r))
        if (!list.length) return null
        return (
          <div key={t.name}>
            <p className="mb-1 px-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t.name}</p>
            {list.map((r) => {
              const id = idOf(r)
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => go(id)}
                  title={`${r.method} ${r.path}`}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${open === id ? "bg-primary/10 font-medium text-primary" : "text-foreground hover:bg-muted"}`}
                >
                  <MethodPill method={r.method} small />
                  <span className="min-w-0 truncate">{r.summary}</span>
                </button>
              )
            })}
          </div>
        )
      })}
      {needle && !routes.some(match) && <p className="px-2 text-muted-foreground">No endpoint matches.</p>}
    </nav>
  )

  return (
    <div className="flex min-w-0 gap-6 rounded-xl border bg-card lg:min-h-[calc(100vh-5.5rem)]">
      <aside className="hidden w-72 shrink-0 border-r lg:block">
        <div className="sticky top-12 max-h-[calc(100vh-3rem)] overflow-y-auto p-4">
          <ApiSwitch className="mb-4" />
          {nav}
        </div>
      </aside>

      <div className="min-w-0 flex-1 p-4 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center gap-2 lg:hidden">
          <ApiSwitch />
          <button type="button" onClick={() => setMenu(true)} className="inline-flex items-center gap-2 rounded-md border bg-background px-3 py-2 text-sm font-medium">
            <Menu className="h-4 w-4" /> Browse endpoints
          </button>
        </div>

        {route ? <Endpoint r={route} ex={examples[keyOf(route)]} base={base} /> : <GuidePage id={open} props={props} onOpen={go} />}

        <div className="mt-10 grid grid-cols-2 gap-3 border-t pt-4 text-sm">
          <div>
            {at > 0 && (
              <button type="button" onClick={() => go(order[at - 1])} className="group flex max-w-full items-center gap-1 text-left text-muted-foreground hover:text-foreground">
                <ChevronLeft className="h-4 w-4 shrink-0" /> <span className="truncate">{label(order[at - 1])}</span>
              </button>
            )}
          </div>
          <div className="flex justify-end">
            {at < order.length - 1 && (
              <button type="button" onClick={() => go(order[at + 1])} className="flex max-w-full items-center gap-1 text-right text-muted-foreground hover:text-foreground">
                <span className="truncate">{label(order[at + 1])}</span> <ChevronRight className="h-4 w-4 shrink-0" />
              </button>
            )}
          </div>
        </div>
      </div>

      {menu && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Endpoints">
          <button type="button" aria-label="Close" className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
          <div className="absolute inset-y-0 left-0 w-[85%] max-w-xs overflow-y-auto bg-background p-4 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">Endpoints</p>
              <button type="button" onClick={() => setMenu(false)} aria-label="Close" className="rounded p-1 hover:bg-muted">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
          </div>
        </div>
      )}
    </div>
  )
}
