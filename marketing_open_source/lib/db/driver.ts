// The two databases behind one small interface: SQLite (a file, the default) and Postgres (DATABASE_URL).
// Statements use "?" placeholders; the Postgres driver numbers them ($1, $2…).

import type { Dialect } from "./ddl"

export type Row = Record<string, unknown>

export interface Driver {
    dialect: Dialect
    /** run one statement and return its rows (SELECT, or anything with RETURNING) */
    all(sql: string, params?: unknown[]): Promise<Row[]>
    /** run one statement that returns nothing */
    run(sql: string, params?: unknown[]): Promise<void>
    close(): Promise<void>
}

export const openSqlite = async (file: string): Promise<Driver> => {
    const { default: Database } = await import("better-sqlite3")
    const db = new Database(file)
    // WAL lets the dashboard read while the WhatsApp worker writes; foreign keys are off by default in SQLite
    db.pragma("journal_mode = WAL")
    db.pragma("synchronous = NORMAL")
    db.pragma("foreign_keys = ON")
    db.pragma("busy_timeout = 5000")
    // case-insensitive LIKE is SQLite's default; ilike maps onto it, so make plain LIKE case-sensitive like Postgres
    db.pragma("case_sensitive_like = ON")
    const prepared = new Map<string, import("better-sqlite3").Statement>()
    const stmt = (sql: string) => {
        let s = prepared.get(sql)
        if (!s) {
            s = db.prepare(sql)
            if (prepared.size > 500) prepared.clear()
            prepared.set(sql, s)
        }
        return s
    }
    return {
        dialect: "sqlite",
        all: async (sql, params = []) => {
            const s = stmt(sql)
            return s.reader ? (s.all(...(params as unknown[])) as Row[]) : (s.run(...(params as unknown[])), [])
        },
        run: async (sql, params = []) => {
            if (params.length) stmt(sql).run(...(params as unknown[]))
            else db.exec(sql)
        },
        close: async () => { db.close() },
    }
}

/** "?" → "$1, $2…", skipping quoted strings and identifiers. */
const numberPlaceholders = (sql: string) => {
    let out = ""
    let n = 0
    let quote: string | null = null
    for (const ch of sql) {
        if (quote) {
            if (ch === quote) quote = null
            out += ch
        } else if (ch === "'" || ch === '"') {
            quote = ch
            out += ch
        } else if (ch === "?") out += `$${++n}`
        else out += ch
    }
    return out
}

export const openPostgres = async (url: string): Promise<Driver> => {
    const pg = await import("pg")
    const { Pool, types } = pg.default ?? pg
    // timestamps as ISO strings (like SQLite), counts and big integers as numbers
    const iso = (v: string) => (v === "infinity" || v === "-infinity" ? v : new Date(v).toISOString())
    types.setTypeParser(1184, iso) // timestamptz
    types.setTypeParser(1114, (v: string) => iso(v + "Z")) // timestamp
    types.setTypeParser(20, (v: string) => Number(v)) // int8
    types.setTypeParser(1700, (v: string) => Number(v)) // numeric
    const pool = new Pool({ connectionString: url, max: 10 })
    return {
        dialect: "postgres",
        all: async (sql, params = []) => (await pool.query(numberPlaceholders(sql), params as unknown[])).rows as Row[],
        run: async (sql, params = []) => { await pool.query(numberPlaceholders(sql), params as unknown[]) },
        close: async () => { await pool.end() },
    }
}
