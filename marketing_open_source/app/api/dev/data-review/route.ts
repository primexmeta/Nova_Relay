import { NextResponse, type NextRequest } from "next/server"
import { promises as fs } from "node:fs"
import path from "node:path"
import { getDb } from "@/lib/db"
import { tableByName } from "@/lib/db/schema"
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

export async function GET(request: NextRequest) {
  const user = await guard()
  if (user instanceof NextResponse) return user
  const pagePath = request.nextUrl.searchParams.get("path") ?? "/"
  const page = findReviewPage(pagePath)
  if (!page) return NextResponse.json({ page: null })
  try {
    const tables = []
    for (const table of page.tables) {
      const def = tableByName.get(table)
      if (!def) {
        tables.push({ table, missing: true, columns: [], rows: [], count: 0 })
        continue
      }
      const columns = Object.entries(def.columns).map(([name, c]) => ({
        name,
        type: c.type,
        nullable: !c.notNull && !c.pk,
        comment: c.oneOf ? `one of: ${c.oneOf.join(", ")}` : c.references ? `→ ${c.references.table}.${c.references.column}` : null,
      }))
      const order = ["updated_at", "created_at", "sent_at", "last_message_at"].find((c) => c in def.columns)
      const counted = await getDb().from(table).select("*", { count: "exact", head: true })
      let q = getDb().from(table).select("*").limit(3)
      if (order) q = q.order(order, { ascending: false, nullsFirst: false })
      const rows = await q
      if (counted.error || rows.error) throw new Error((counted.error ?? rows.error)!.message)
      const safe = table === "app_owner" ? (rows.data ?? []).map((r: Record<string, unknown>) => ({ ...r, password_hash: "(hidden)" })) : rows.data ?? []
      tables.push({ table, comment: def.comment, columns, rows: safe, count: counted.count ?? 0 })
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
