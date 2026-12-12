import { NextResponse, type NextRequest } from "next/server"
import { promises as fs } from "node:fs"
import path from "node:path"
import { Client } from "pg"
import { requireOwner } from "@/lib/require-user"
import { findReviewPage, isDataReviewEnabled } from "@/lib/data-review/pages"
import { signWorkerToken } from "@/lib/worker-token"

// Development tool behind the Data panel. GET: every column of the tables a page could draw from, with row counts and
// the latest rows. POST: save the owner's picks to data-review/selections.json. Off unless DATA_REVIEW=1 in dev.

const SELECTIONS = path.join(process.cwd(), "data-review", "selections.json")

async function guard() {
  if (!isDataReviewEnabled()) return NextResponse.json({ error: "Data review is off" }, { status: 404 })
  try {
    const user = await requireOwner()
    return user
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
}

async function readSelections(): Promise<Record<string, unknown>> {
  try {
    return JSON.parse(await fs.readFile(SELECTIONS, "utf8"))
  } catch {
    return {}
  }
}

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`

export async function GET(request: NextRequest) {
  const user = await guard()
  if (user instanceof NextResponse) return user
  const pagePath = request.nextUrl.searchParams.get("path") ?? "/"
  const page = findReviewPage(pagePath)
  if (!page) return NextResponse.json({ page: null })
  if (!process.env.DATABASE_URL) return NextResponse.json({ error: "Set DATABASE_URL in .env.local" }, { status: 500 })

  const db = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 })
  try {
    await db.connect()
  } catch (e) {
    return NextResponse.json(
      { page, error: `Cannot reach the database at DATABASE_URL (${e instanceof Error ? e.message : String(e)}). Is the local Supabase running?` },
      { status: 503 },
    )
  }
  try {
    const tables = []
    for (const table of page.tables) {
      const meta = await db.query(
        `select obj_description(c.oid) as comment, c.relkind from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relname = $1`,
        [table],
      )
      if (!meta.rowCount) {
        tables.push({ table, missing: true, columns: [], rows: [], count: 0 })
        continue
      }
      const cols = await db.query(
        `select a.attname as name, format_type(a.atttypid, a.atttypmod) as type, not a.attnotnull as nullable,
                col_description(a.attrelid, a.attnum) as comment
         from pg_attribute a where a.attrelid = ('public.' || quote_ident($1))::regclass and a.attnum > 0 and not a.attisdropped
         order by a.attnum`,
        [table],
      )
      const names: string[] = cols.rows.map((c) => c.name)
      const order = ["updated_at", "created_at", "sent_at", "last_message_at"].find((c) => names.includes(c))
      const count = await db.query(`select count(*)::int as n from public.${ident(table)}`)
      const rows = await db.query(
        `select * from public.${ident(table)} ${order ? `order by ${ident(order)} desc nulls last` : ""} limit 3`,
      )
      tables.push({ table, comment: meta.rows[0].comment, columns: cols.rows, rows: rows.rows, count: count.rows[0].n })
    }

    const live: Record<string, unknown> = {}
    if (page.live?.includes("whatsapp_status")) {
      try {
        const token = signWorkerToken({ userId: user.id }, process.env.APP_SECRET ?? "")
        const res = await fetch(`http://127.0.0.1:${process.env.PORT ?? 3000}/v1/whatsapp/status`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        })
        live.whatsapp_status = await res.json()
      } catch (e) {
        live.whatsapp_status = { error: e instanceof Error ? e.message : String(e) }
      }
    }

    const selections = await readSelections()
    return NextResponse.json({ page, tables, live, selection: selections[page.route] ?? null })
  } catch (e) {
    return NextResponse.json({ page, error: `Database query failed: ${e instanceof Error ? e.message : String(e)}` }, { status: 500 })
  } finally {
    await db.end().catch(() => undefined)
  }
}

export async function POST(request: NextRequest) {
  const user = await guard()
  if (user instanceof NextResponse) return user
  const body = await request.json()
  const page = findReviewPage(String(body.path ?? ""))
  if (!page) return NextResponse.json({ error: "Unknown page" }, { status: 400 })
  const selections = await readSelections()
  selections[page.route] = {
    title: page.title,
    fields: Array.isArray(body.fields) ? body.fields.map(String) : [],
    notes: String(body.notes ?? ""),
    approved: Boolean(body.approved),
    updatedAt: new Date().toISOString(),
  }
  await fs.mkdir(path.dirname(SELECTIONS), { recursive: true })
  await fs.writeFile(SELECTIONS, JSON.stringify(selections, null, 2) + "\n")
  return NextResponse.json({ ok: true, selection: selections[page.route] })
}
