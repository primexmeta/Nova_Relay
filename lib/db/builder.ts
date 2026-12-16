/* eslint-disable @typescript-eslint/no-explicit-any -- rows a caller has not typed default to any, as in supabase-js */
// The chainable query shape the app's code is written against, recorded as a plain QuerySpec. It runs nothing itself:
// on the server lib/db/query.ts turns the spec into SQL; in the browser lib/db/remote.ts posts it to /api/db.
// No Node or database imports, so it is safe in browser bundles.
//
//   const { data, error, count } = await db().from("wa_messages").select("id, body").eq("conversation_id", id)
//       .order("created_at", { ascending: false }).limit(50)

type Row = Record<string, unknown>

export type DbError = { message: string; code: string; details: string | null; hint: string | null }
export type DbResult<T = any> = { data: T; error: DbError | null; count: number | null; status: number; statusText: string }

export type Op = "eq" | "neq" | "gt" | "gte" | "lt" | "lte" | "like" | "ilike" | "is" | "in" | "contains"
export type Cond =
    | { kind: "op"; col: string; op: Op; value: unknown; negate?: boolean }
    | { kind: "or"; conds: Cond[] }
    | { kind: "and"; conds: Cond[] }

export const OPS = new Set<Op>(["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "is", "in", "contains"])

export class BadQuery extends Error {
    constructor(message: string, public code = "PGRST100") { super(message) }
}

/** One serialisable description of a chain, so the browser can send it to the server (lib/db/remote.ts). */
export type QuerySpec = {
    table: string
    action: "select" | "insert" | "upsert" | "update" | "delete"
    columns?: string
    count?: "exact" | "planned" | "estimated" | null
    head?: boolean
    values?: unknown
    onConflict?: string
    ignoreDuplicates?: boolean
    returning?: boolean
    where: Cond[]
    order: { col: string; ascending: boolean; nullsFirst?: boolean }[]
    limit?: number
    offset?: number
    single?: "single" | "maybe"
    /** set when the chain itself was invalid (unknown operator, unparsable filter); the query then only returns this error */
    invalid?: string
}

export class Query<T = any[]> implements PromiseLike<DbResult<T>> {
    spec: QuerySpec

    constructor(table: string, private exec: (spec: QuerySpec) => Promise<DbResult<any>>, spec?: QuerySpec) {
        this.spec = spec ?? { table, action: "select", where: [], order: [] }
    }

    // ── what to do ────────────────────────────────────────────────────────────────────────────────────────────────
    select(columns = "*", opts: { count?: "exact" | "planned" | "estimated"; head?: boolean } = {}): Query<T> {
        if (this.spec.action === "select") {
            this.spec.columns = columns
            this.spec.count = opts.count ?? null
            this.spec.head = !!opts.head
        } else {
            // insert(...).select() / update(...).select(): return the written rows
            this.spec.returning = true
            this.spec.columns = columns
        }
        return this
    }
    insert(values: Row | Row[], _opts: { count?: string; defaultToNull?: boolean } = {}): Query<T> {
        this.spec.action = "insert"
        this.spec.values = values
        return this
    }
    upsert(values: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean; defaultToNull?: boolean } = {}): Query<T> {
        this.spec.action = "upsert"
        this.spec.values = values
        this.spec.onConflict = opts.onConflict
        this.spec.ignoreDuplicates = !!opts.ignoreDuplicates
        return this
    }
    update(values: Row, _opts: { count?: string } = {}): Query<T> {
        this.spec.action = "update"
        this.spec.values = values
        return this
    }
    delete(_opts: { count?: string } = {}): Query<T> {
        this.spec.action = "delete"
        return this
    }

    // ── filters ───────────────────────────────────────────────────────────────────────────────────────────────────
    private add(col: string, op: Op, value: unknown, negate = false) {
        this.spec.where.push({ kind: "op", col, op, value, negate })
        return this
    }
    eq(col: string, v: unknown) { return this.add(col, "eq", v) }
    neq(col: string, v: unknown) { return this.add(col, "neq", v) }
    gt(col: string, v: unknown) { return this.add(col, "gt", v) }
    gte(col: string, v: unknown) { return this.add(col, "gte", v) }
    lt(col: string, v: unknown) { return this.add(col, "lt", v) }
    lte(col: string, v: unknown) { return this.add(col, "lte", v) }
    like(col: string, v: string) { return this.add(col, "like", v) }
    ilike(col: string, v: string) { return this.add(col, "ilike", v) }
    is(col: string, v: null | boolean) { return this.add(col, "is", v) }
    in(col: string, v: readonly unknown[]) { return this.add(col, "in", [...v]) }
    contains(col: string, v: unknown) { return this.add(col, "contains", v) }
    match(obj: Row) {
        for (const [k, v] of Object.entries(obj)) this.add(k, "eq", v)
        return this
    }
    /** not("media_url", "is", null) · not("id", "in", "(a,b)") */
    not(col: string, op: string, v: unknown) {
        if (!OPS.has(op as Op)) return this.bad(`unsupported operator "${op}"`)
        return this.add(col, op as Op, op === "in" ? parseList(v) : v, true)
    }
    /** PostgREST filter text: or("a.eq.1,b.is.null,c.in.(x,y)") */
    or(filters: string) {
        try {
            this.spec.where.push({ kind: "or", conds: parseLogic(filters) })
        } catch (e) {
            this.bad(e instanceof Error ? e.message : String(e))
        }
        return this
    }
    filter(col: string, op: string, v: unknown) {
        const negate = op.startsWith("not.")
        const o = (negate ? op.slice(4) : op) as Op
        if (!OPS.has(o)) return this.bad(`unsupported operator "${op}"`)
        return this.add(col, o, o === "in" ? parseList(v) : v, negate)
    }
    private bad(message: string) {
        this.spec.invalid ??= message
        return this
    }

    // ── shape of the result ───────────────────────────────────────────────────────────────────────────────────────
    order(col: string, opts: { ascending?: boolean; nullsFirst?: boolean; foreignTable?: string; referencedTable?: string } = {}) {
        this.spec.order.push({ col, ascending: opts.ascending ?? true, nullsFirst: opts.nullsFirst })
        return this
    }
    limit(n: number) {
        this.spec.limit = n
        return this
    }
    range(from: number, to: number) {
        this.spec.offset = from
        this.spec.limit = to - from + 1
        return this
    }
    single(): Query<any> {
        this.spec.single = "single"
        return this
    }
    maybeSingle(): Query<any> {
        this.spec.single = "maybe"
        return this
    }
    /** accepted for compatibility; results are already plain objects */
    returns<U>(): Query<U> { return this as unknown as Query<U> }
    abortSignal(_s: AbortSignal) { return this }

    then<A = DbResult<T>, B = never>(ok?: ((v: DbResult<T>) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null): Promise<A | B> {
        // a bad chain (unknown operator…) comes back as an error result, like every other failure
        let p: Promise<DbResult<any>>
        try { p = this.exec(this.spec) } catch (e) { p = Promise.resolve(badResult(e)) }
        return p.then(ok, fail) as Promise<A | B>
    }
}

// ── parsing PostgREST filter text ────────────────────────────────────────────────────────────────────────────────

export const parseList = (v: unknown): unknown[] => {
    if (Array.isArray(v)) return v
    const s = String(v).trim().replace(/^\(/, "").replace(/\)$/, "")
    return s ? s.split(",").map((x) => x.trim().replace(/^"(.*)"$/, "$1")) : []
}

/** splits on commas that are not inside parentheses */
const splitTop = (s: string): string[] => {
    const out: string[] = []
    let depth = 0
    let cur = ""
    for (const ch of s) {
        if (ch === "(") depth++
        if (ch === ")") depth--
        if (ch === "," && depth === 0) {
            out.push(cur)
            cur = ""
        } else cur += ch
    }
    if (cur.trim()) out.push(cur)
    return out.map((x) => x.trim())
}

export const parseLogic = (s: string): Cond[] =>
    splitTop(s).map((part): Cond => {
        const group = part.match(/^(not\.)?(and|or)\((.*)\)$/)
        if (group) return { kind: group[2] as "and" | "or", conds: parseLogic(group[3]!) }
        const m = part.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\.(not\.)?([a-z]+)\.(.*)$/)
        if (!m) throw new BadQuery(`could not parse filter "${part}"`)
        const op = m[3] as Op
        if (!OPS.has(op)) throw new BadQuery(`unsupported operator "${op}"`)
        let value: unknown = m[4]
        if (op === "in") value = parseList(value)
        else if (op === "is") value = value === "null" ? null : value === "true" ? true : value === "false" ? false : value
        return { kind: "op", col: m[1]!, op, value, negate: !!m[2] }
    })


/** A failure as a result object (queries never throw). */
export const badResult = (e: unknown): DbResult<any> => ({
    data: null,
    error: { message: e instanceof Error ? e.message : String(e), code: (e as { code?: string })?.code ?? "PGRST100", details: null, hint: null },
    count: null,
    status: 400,
    statusText: "Bad Request",
})
