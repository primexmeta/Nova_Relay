/* eslint-disable @typescript-eslint/no-explicit-any -- rows a caller has not typed default to any, as in supabase-js */
// A small query builder with the chainable shape the app's code was written against:
//
//   const { data, error, count } = await db().from("wa_messages").select("id, body").eq("conversation_id", id)
//       .order("created_at", { ascending: false }).limit(50)
//
// It turns the chain into one parameterised SQL statement for SQLite or Postgres, converts values by column type
// (lib/db/convert.ts), runs the work the database triggers used to do (lib/db/hooks.ts) and publishes every row change
// (lib/db/events.ts). It never throws: failures come back as `error`, as callers expect.
//
// Every table, column and operator is checked against schema.ts before any SQL is built, so a chain that arrives
// from the browser (lib/db/remote.ts) cannot reach anything else.

import { randomBytes, randomUUID } from "node:crypto"
import { quoteIdent as q, type Dialect } from "./ddl"
import type { Driver, Row } from "./driver"
import { rowFromDb, toDb } from "./convert"
import { emitChange } from "./events"
import { afterWrite, beforeInsert } from "./hooks"
import { columnTypes, tableByName, type ColType } from "./schema"
import { BadQuery, type Cond, type DbResult, type QuerySpec } from "./builder"

export { Query, type DbResult, type DbError, type QuerySpec } from "./builder"

// ── SQL ──────────────────────────────────────────────────────────────────────────────────────────────────────────

type Ctx = { table: string; types: Record<string, ColType>; d: Dialect; params: unknown[] }

const col = (c: Ctx, name: string) => {
    if (!(name in c.types)) throw new BadQuery(`column ${c.table}.${name} does not exist`, "42703")
    return q(name)
}

const param = (c: Ctx, name: string, v: unknown) => {
    c.params.push(toDb(v, c.types[name], c.d))
    return "?"
}

const condSql = (c: Ctx, cond: Cond): string => {
    if (cond.kind !== "op") {
        const parts = cond.conds.map((x) => condSql(c, x))
        return parts.length ? `(${parts.join(cond.kind === "or" ? " OR " : " AND ")})` : cond.kind === "or" ? "0=1" : "1=1"
    }
    const k = col(c, cond.col)
    const type = c.types[cond.col]
    let sql: string
    switch (cond.op) {
        case "eq": sql = cond.value === null ? `${k} IS NULL` : `${k} = ${param(c, cond.col, cond.value)}`; break
        case "neq": sql = cond.value === null ? `${k} IS NOT NULL` : `${k} <> ${param(c, cond.col, cond.value)}`; break
        case "gt": sql = `${k} > ${param(c, cond.col, cond.value)}`; break
        case "gte": sql = `${k} >= ${param(c, cond.col, cond.value)}`; break
        case "lt": sql = `${k} < ${param(c, cond.col, cond.value)}`; break
        case "lte": sql = `${k} <= ${param(c, cond.col, cond.value)}`; break
        case "like":
            c.params.push(String(cond.value))
            sql = c.d === "sqlite" ? `${k} LIKE ? ESCAPE '\\'` : `${k} LIKE ?`
            break
        case "ilike":
            c.params.push(String(cond.value))
            sql = c.d === "sqlite" ? `lower(${k}) LIKE lower(?) ESCAPE '\\'` : `${k} ILIKE ?`
            break
        case "is":
            if (cond.value === null) sql = `${k} IS NULL`
            else sql = c.d === "sqlite" ? `${k} = ${cond.value ? 1 : 0}` : `${k} IS ${cond.value ? "TRUE" : "FALSE"}`
            break
        case "in": {
            const list = cond.value as unknown[]
            sql = list.length ? `${k} IN (${list.map((v) => param(c, cond.col, v)).join(", ")})` : "0=1"
            break
        }
        case "contains": {
            const items = Array.isArray(cond.value) ? cond.value : [cond.value]
            if (c.d === "postgres") {
                c.params.push(type === "json" ? JSON.stringify(cond.value) : items)
                sql = `${k} @> ?`
            } else {
                sql = items.length
                    ? `(${items.map((v) => { c.params.push(v); return `EXISTS (SELECT 1 FROM json_each(${k}) WHERE value = ?)` }).join(" AND ")})`
                    : "1=1"
            }
            break
        }
    }
    return cond.negate ? `NOT (${sql})` : sql
}

const whereSql = (c: Ctx, where: Cond[]) => (where.length ? ` WHERE ${where.map((w) => condSql(c, w)).join(" AND ")}` : "")

const selectList = (c: Ctx, columns: string | undefined): string[] | "*" => {
    const s = (columns ?? "*").trim()
    if (s === "*" || s === "") return "*"
    const cols = s.split(",").map((x) => x.trim()).filter(Boolean)
    for (const x of cols) {
        if (x === "*") return "*"
        if (/[()>:]/.test(x)) throw new BadQuery(`"${x}": embedded or renamed columns are not supported; read the related table separately`)
        col(c, x)
    }
    return cols
}

const orderSql = (c: Ctx, order: QuerySpec["order"]) => {
    if (!order.length) return ""
    // Postgres puts NULLs last when ascending and first when descending; spell it out so SQLite matches
    return " ORDER BY " + order.map((o) => `${col(c, o.col)} ${o.ascending ? "ASC" : "DESC"} NULLS ${(o.nullsFirst ?? !o.ascending) ? "FIRST" : "LAST"}`).join(", ")
}

const pick = (row: Row, cols: string[] | "*") => (cols === "*" ? row : Object.fromEntries(cols.map((k) => [k, row[k] ?? null])))

const fail = (e: unknown): DbResult<any> => {
    const err = e as { message?: string; code?: string; detail?: string }
    let code = err.code ?? "XX000"
    const message = err.message ?? String(e)
    // SQLite's constraint errors, under the Postgres codes callers check for
    if (/UNIQUE constraint failed|SQLITE_CONSTRAINT_(UNIQUE|PRIMARYKEY)/.test(message) || code === "SQLITE_CONSTRAINT_UNIQUE" || code === "SQLITE_CONSTRAINT_PRIMARYKEY") code = "23505"
    else if (/FOREIGN KEY constraint failed/.test(message) || code === "SQLITE_CONSTRAINT_FOREIGNKEY") code = "23503"
    else if (/NOT NULL constraint failed/.test(message) || code === "SQLITE_CONSTRAINT_NOTNULL") code = "23502"
    else if (/CHECK constraint failed/.test(message) || code === "SQLITE_CONSTRAINT_CHECK") code = "23514"
    return { data: null, error: { message, code, details: err.detail ?? null, hint: null }, count: null, status: 400, statusText: "Bad Request" }
}

const ok = (data: unknown, count: number | null = null, status = 200): DbResult<any> => ({ data, error: null, count, status, statusText: "OK" })

/** Fill in generated defaults ("uuid", "now", "hex") the way the database would. */
const withDefaults = (table: string, row: Row): Row => {
    const t = tableByName.get(table)
    if (!t) return row
    const out = { ...row }
    for (const [k, c] of Object.entries(t.columns)) {
        if (out[k] !== undefined) continue
        if (c.default === "uuid") out[k] = randomUUID()
        else if (c.default === "now") out[k] = new Date().toISOString()
        else if (c.default === "hex") out[k] = randomBytes(16).toString("hex")
    }
    return out
}

const conflictTarget = (table: string, onConflict?: string): string[] => {
    if (onConflict) return onConflict.split(",").map((x) => x.trim()).filter(Boolean)
    const t = tableByName.get(table)!
    return t.primaryKey ?? Object.entries(t.columns).filter(([, c]) => c.pk).map(([k]) => k)
}

const keyOf = (row: Row, cols: string[]) => JSON.stringify(cols.map((k) => row[k] ?? null))

export const run = async (spec: QuerySpec, getDriver: () => Promise<Driver>): Promise<DbResult<any>> => {
    try {
        if (spec.invalid) throw new BadQuery(spec.invalid)
        const types = columnTypes(spec.table)
        if (!types) throw new BadQuery(`relation "${spec.table}" does not exist`, "42P01")
        const d = await getDriver()
        const ctx = (): Ctx => ({ table: spec.table, types, d: d.dialect, params: [] })
        const read = (rows: Row[]) => rows.map((r) => rowFromDb(r, types, d.dialect))
        const isTable = tableByName.has(spec.table)
        if (spec.action !== "select" && !isTable) throw new BadQuery(`cannot write to view "${spec.table}"`)

        if (spec.action === "select") {
            const c = ctx()
            const cols = selectList(c, spec.columns)
            const where = whereSql(c, spec.where)
            const whereParams = [...c.params]
            let count: number | null = null
            if (spec.count) {
                const [r] = await d.all(`SELECT count(*) AS n FROM ${q(spec.table)}${where}`, whereParams)
                count = Number(r?.n ?? 0)
            }
            if (spec.head) return ok(null, count)
            let sql = `SELECT ${cols === "*" ? "*" : cols.map(q).join(", ")} FROM ${q(spec.table)}${where}${orderSql(c, spec.order)}`
            const limit = spec.single === "single" || spec.single === "maybe" ? Math.min(spec.limit ?? 2, 2) : spec.limit
            if (limit !== undefined) sql += ` LIMIT ${Math.max(0, Math.floor(limit))}`
            if (spec.offset) sql += ` OFFSET ${Math.max(0, Math.floor(spec.offset))}`
            const rows = read(await d.all(sql, c.params))
            return shape(rows, spec, count)
        }

        if (spec.action === "insert" || spec.action === "upsert") {
            const input = (Array.isArray(spec.values) ? spec.values : [spec.values]) as Row[]
            if (!input.length) return ok(spec.returning ? [] : null, null, 201)
            for (const r of input) for (const k of Object.keys(r)) if (!(k in types)) throw new BadQuery(`column ${spec.table}.${k} does not exist`, "42703")
            // one after another: each row's send time is spaced from the previous row of the same batch
            const batch = {}
            const rows: Row[] = []
            for (const r of input) rows.push(await beforeInsert(spec.table, withDefaults(spec.table, r), d, batch))
            const target = spec.action === "upsert" ? conflictTarget(spec.table, spec.onConflict) : []
            // which rows already exist, so each change is reported (and triggers run) as an insert or an update
            let existing = new Map<string, Row>()
            if (spec.action === "upsert" && target.length) {
                const c = ctx()
                const conds: Cond[] = [{ kind: "or", conds: rows.map((r) => ({ kind: "and", conds: target.map((k) => ({ kind: "op", col: k, op: "eq", value: r[k] ?? null }) as Cond) }) as Cond) }]
                const found = read(await d.all(`SELECT * FROM ${q(spec.table)}${whereSql(c, conds)}`, c.params))
                existing = new Map(found.map((r) => [keyOf(r, target), r]))
            }
            const written: Row[] = []
            // rows with the same set of keys go in one statement
            const groups = new Map<string, Row[]>()
            for (const r of rows) {
                const sig = Object.keys(r).sort().join(",")
                groups.set(sig, [...(groups.get(sig) ?? []), r])
            }
            const provided = new Set(input.flatMap((r) => Object.keys(r)))
            for (const group of groups.values()) {
                const keys = Object.keys(group[0]!)
                for (let i = 0; i < group.length; i += 200) {
                    const chunk = group.slice(i, i + 200)
                    const c = ctx()
                    const values = chunk.map((r) => `(${keys.map((k) => param(c, k, r[k])).join(", ")})`).join(", ")
                    let sql = `INSERT INTO ${q(spec.table)} (${keys.map(q).join(", ")}) VALUES ${values}`
                    if (spec.action === "upsert") {
                        target.forEach((k) => col(c, k))
                        if (spec.ignoreDuplicates) sql += ` ON CONFLICT (${target.map(q).join(", ")}) DO NOTHING`
                        else {
                            const set = keys.filter((k) => !target.includes(k) && (provided.has(k) || k === "updated_at"))
                            // nothing to change: a no-op update still returns the existing row
                            const assignments = (set.length ? set : [target[0]!]).map((k) => `${q(k)} = excluded.${q(k)}`)
                            sql += ` ON CONFLICT (${target.map(q).join(", ")}) DO UPDATE SET ${assignments.join(", ")}`
                        }
                    }
                    written.push(...read(await d.all(`${sql} RETURNING *`, c.params)))
                }
            }
            for (const r of written) {
                const old = existing.get(keyOf(r, target))
                const eventType = old ? "UPDATE" : "INSERT"
                emitChange({ table: spec.table, eventType, new: r, old: old ?? {} })
                await afterWrite(spec.table, eventType, r, old ?? null, d)
            }
            const out = spec.returning ? written.map((r) => pick(r, selectList(ctx(), spec.columns))) : null
            return shape(out, spec, null, 201)
        }

        if (spec.action === "update") {
            const patch = { ...(spec.values as Row) }
            for (const k of Object.keys(patch)) if (!(k in types)) throw new BadQuery(`column ${spec.table}.${k} does not exist`, "42703")
            if ("updated_at" in types && patch.updated_at === undefined) patch.updated_at = new Date().toISOString()
            const keys = Object.keys(patch)
            if (!keys.length) return ok(spec.returning ? [] : null)
            // the rows as they were, for the change events and the status trigger
            const before = ctx()
            const oldRows = read(await d.all(`SELECT * FROM ${q(spec.table)}${whereSql(before, spec.where)}`, before.params))
            if (!oldRows.length) return shape(spec.returning ? [] : null, spec, null)
            const c = ctx()
            const set = keys.map((k) => `${col(c, k)} = ${param(c, k, patch[k])}`).join(", ")
            const rows = read(await d.all(`UPDATE ${q(spec.table)} SET ${set}${whereSql(c, spec.where)} RETURNING *`, c.params))
            const pk = conflictTarget(spec.table)
            const oldByKey = new Map(oldRows.map((r) => [keyOf(r, pk), r]))
            for (const r of rows) {
                const old = oldByKey.get(keyOf(r, pk)) ?? null
                emitChange({ table: spec.table, eventType: "UPDATE", new: r, old: old ?? {} })
                await afterWrite(spec.table, "UPDATE", r, old, d)
            }
            return shape(spec.returning ? rows.map((r) => pick(r, selectList(ctx(), spec.columns))) : null, spec, null)
        }

        // delete
        const c = ctx()
        const rows = read(await d.all(`DELETE FROM ${q(spec.table)}${whereSql(c, spec.where)} RETURNING *`, c.params))
        for (const r of rows) emitChange({ table: spec.table, eventType: "DELETE", new: {}, old: r })
        return shape(spec.returning ? rows.map((r) => pick(r, selectList(ctx(), spec.columns))) : null, spec, null)
    } catch (e) {
        return fail(e)
    }
}

const shape = (rows: Row[] | null, spec: QuerySpec, count: number | null, status = 200): DbResult<any> => {
    if (!spec.single || rows === null) return ok(rows, count, status)
    if (rows.length === 1) return ok(rows[0], count, status)
    if (rows.length === 0 && spec.single === "maybe") return ok(null, count, status)
    return {
        data: null,
        error: { message: "JSON object requested, multiple (or no) rows returned", code: "PGRST116", details: `The result contains ${rows.length} rows`, hint: null },
        count,
        status: 406,
        statusText: "Not Acceptable",
    }
}
