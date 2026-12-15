import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ROUTES, TAGS, type Field, type RouteDoc } from "@/lib/openapi/routes"
import { AUTH_TEXT, ERROR_TEXT, LEGACY_ERROR_TEXT, RATE_LIMIT_TEXT, SCOPE_TEXT } from "@/lib/openapi/spec"

// Rendered from lib/openapi/routes.ts, the same list /v1/openapi.json is built from (F18).

export const dynamic = "force-dynamic"

const METHOD_STYLE: Record<RouteDoc["method"], string> = {
  GET: "bg-sky-100 text-sky-800 border-sky-200",
  POST: "bg-emerald-100 text-emerald-800 border-emerald-200",
  PUT: "bg-amber-100 text-amber-800 border-amber-200",
  PATCH: "bg-violet-100 text-violet-800 border-violet-200",
  DELETE: "bg-red-100 text-red-800 border-red-200",
}

const slug = (tag: string) => tag.toLowerCase().replace(/[^a-z0-9]+/g, "-")

function FieldTable({ title, fields }: { title: string; fields: Field[] }) {
  return (
    <div className="mt-2">
      <p className="text-xs font-medium text-muted-foreground">{title}</p>
      <Table className="mt-1 text-xs">
        <TableHeader>
          <TableRow>
            <TableHead className="h-8">Field</TableHead>
            <TableHead className="h-8">Type</TableHead>
            <TableHead className="h-8">Required</TableHead>
            <TableHead className="h-8">Notes</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {fields.map((f) => (
            <TableRow key={f.name}>
              <TableCell className="py-1.5 font-mono">{f.name}</TableCell>
              <TableCell className="py-1.5">{f.type}</TableCell>
              <TableCell className="py-1.5">{f.required ? "yes" : ""}</TableCell>
              <TableCell className="whitespace-normal py-1.5 text-muted-foreground">{f.description ?? ""}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function RouteCell({ r, base }: { r: RouteDoc; base: string }) {
  const hasDetails = Boolean(r.query?.length || r.body?.length || r.notes || r.example)
  const curl = [
    `curl -X ${r.method} ${base}${r.path}`,
    r.scope ? `  -H "x-api-key: <key>"` : "",
    r.body?.length && r.bodyType !== "multipart" ? `  -H "Content-Type: application/json" -d '{ ... }'` : "",
  ].filter(Boolean).join(" \\\n")
  return (
    <div className="min-w-0 whitespace-normal">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${METHOD_STYLE[r.method]}`}>{r.method}</span>
        <code className="break-all text-[13px]">{r.path}</code>
        <span className="text-[11px] text-muted-foreground sm:hidden">
          {r.scope ? `scope: ${r.scope}` : "no scope"}{r.publicKey ? " · public key" : ""}
        </span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{r.summary}</p>
      {(r.sends || r.deletes || r.costsAi) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {r.sends && <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800">Sends on WhatsApp</Badge>}
          {r.deletes && <Badge variant="outline" className="border-red-300 bg-red-50 text-red-700">Cannot be undone</Badge>}
          {r.costsAi && <Badge variant="outline" className="border-violet-300 bg-violet-50 text-violet-700">Costs AI</Badge>}
        </div>
      )}
      {hasDetails && (
        <details className="group mt-2 max-w-[calc(100vw-5rem)] sm:max-w-none">
          <summary className="cursor-pointer select-none text-xs font-medium text-[#128C7E] hover:underline">Details</summary>
          <div className="mt-1 space-y-2">
            {r.notes && <p className="text-xs text-muted-foreground">{r.notes}</p>}
            {r.query?.length ? <FieldTable title="Query" fields={r.query} /> : null}
            {r.body?.length ? <FieldTable title={r.bodyType === "multipart" ? "Body (multipart/form-data)" : "Body (JSON)"} fields={r.body} /> : null}
            {r.example && (
              <div>
                <p className="text-xs font-medium text-muted-foreground">Example response</p>
                <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{r.example}</pre>
              </div>
            )}
            <div>
              <p className="text-xs font-medium text-muted-foreground">cURL</p>
              <pre className="mt-1 overflow-x-auto rounded bg-muted p-2 text-xs">{curl}</pre>
            </div>
          </div>
        </details>
      )}
    </div>
  )
}

export default function WhatsAppApiDocsPage() {
  const base = (process.env.APP_PUBLIC_URL || process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/+$/, "")

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">API documentation</h1>
        <p className="mt-2 text-muted-foreground">
          Every REST route, {ROUTES.length} in all. The same list is served as an OpenAPI file at{" "}
          <a href={`${base}/v1/openapi.json`} className="font-mono text-[#128C7E] hover:underline" target="_blank" rel="noreferrer">/v1/openapi.json</a>.
          For AI assistants, use the <Link href="/mcp" className="text-[#128C7E] hover:underline">MCP servers</Link>.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Base URL and authentication</CardTitle>
            <CardDescription><code className="rounded bg-muted px-2 py-1 text-sm">{base}</code></CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              {AUTH_TEXT.map((t) => <li key={t}>{t}</li>)}
            </ul>
            <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{`curl ${base}/v1/me -H "x-api-key: <key>"`}</pre>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Scopes</CardTitle>
            <CardDescription>Each route needs one. The public key and /v1/auth tokens have read and write.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              {SCOPE_TEXT.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Rate limits</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
              {RATE_LIMIT_TEXT.map((t) => <li key={t}>{t}</li>)}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Errors</CardTitle>
            <CardDescription>{`{ "error": "<code>", "message": "<plain words>" }`}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {ERROR_TEXT.map((e) => (
              <div key={e.status} className="text-sm">
                <div className="flex items-start gap-2">
                  <Badge variant="outline" className="shrink-0 font-mono">{e.status}</Badge>
                  <span className="text-muted-foreground">{e.when}</span>
                </div>
                <pre className="mt-1 whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs">{e.body}</pre>
              </div>
            ))}
            <p className="pt-1 text-xs text-muted-foreground">{LEGACY_ERROR_TEXT}</p>
          </CardContent>
        </Card>
      </div>

      <nav className="flex flex-wrap gap-2" aria-label="API sections">
        {TAGS.map((t) => (
          <a key={t.name} href={`#${slug(t.name)}`} className="rounded-full border bg-background px-3 py-1 text-xs font-medium hover:bg-muted">
            {t.name}
          </a>
        ))}
      </nav>

      {TAGS.map((tag) => {
        const routes = ROUTES.filter((r) => r.tag === tag.name)
        return (
          <Card key={tag.name} id={slug(tag.name)} className="scroll-mt-20">
            <CardHeader>
              <CardTitle className="text-lg">{tag.name}</CardTitle>
              <CardDescription>{tag.description}</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Endpoint</TableHead>
                    <TableHead className="hidden w-24 sm:table-cell">Scope</TableHead>
                    <TableHead className="hidden w-28 sm:table-cell">Public key</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {routes.map((r) => (
                    <TableRow key={`${r.method} ${r.path}`} className="align-top">
                      <TableCell className="py-3"><RouteCell r={r} base={base} /></TableCell>
                      <TableCell className="hidden py-3 sm:table-cell">
                        {r.scope ? <Badge variant="secondary">{r.scope}</Badge> : <span className="text-xs text-muted-foreground">none</span>}
                      </TableCell>
                      <TableCell className="hidden py-3 sm:table-cell">{r.publicKey ? <Badge variant="outline">yes</Badge> : <span className="text-xs text-muted-foreground">no</span>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
