// The app's database. SQLite in DATA_DIR (default ./data/marketing.db) unless DATABASE_URL names a Postgres database.
// It is created and brought up to date on first use: new tables, new columns and the starting rows are added
// automatically, so a fresh clone needs no setup.

import fs from "node:fs"
import path from "node:path"
import { columnDef, createTable, schemaStatements, quoteIdent } from "./ddl"
import { openPostgres, openSqlite, type Driver } from "./driver"
import { TABLES } from "./schema"
import { dataDir } from "./paths"
import { storage } from "./files"
import { Query, run } from "./query"

export { dbEvents, type ChangeEvent } from "./events"
export type { Driver } from "./driver"

export { dataDir } from "./paths"

const g = globalThis as unknown as { __db?: Promise<Driver> }

const open = async (): Promise<Driver> => {
    const url = process.env.DATABASE_URL?.trim()
    let driver: Driver
    if (url && /^postgres(ql)?:\/\//.test(url)) {
        driver = await openPostgres(url)
    } else {
        fs.mkdirSync(dataDir(), { recursive: true })
        driver = await openSqlite(path.join(dataDir(), "marketing.db"))
    }
    await migrate(driver)
    return driver
}

/** The shared connection (one per process). */
export const getDriver = (): Promise<Driver> => {
    if (!g.__db) g.__db = open().catch((e) => { g.__db = undefined; throw e })
    return g.__db
}

const existingColumns = async (d: Driver, table: string): Promise<Set<string> | null> => {
    const rows = d.dialect === "sqlite"
        ? await d.all(`SELECT name FROM pragma_table_info(?)`, [table])
        : await d.all(`SELECT column_name AS name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = ?`, [table])
    return rows.length ? new Set(rows.map((r) => String(r.name))) : null
}

const migrate = async (d: Driver) => {
    const before = new Map<string, Set<string> | null>()
    for (const t of TABLES) before.set(t.name, await existingColumns(d, t.name))

    // columns added to schema.ts after a table was created
    for (const t of TABLES) {
        const have = before.get(t.name)
        if (!have) continue
        for (const [name, c] of Object.entries(t.columns)) {
            if (have.has(name)) continue
            // SQLite cannot add a UNIQUE/PRIMARY KEY column, nor one whose default is an expression: those are left to
            // the query layer (it fills "now"/"uuid" itself) and to the unique indexes below
            const dynamic = c.default === "now" || c.default === "hex" || c.default === "uuid"
            const col = columnDef(name, { ...c, unique: false, pk: false, default: d.dialect === "sqlite" && dynamic ? undefined : c.default, notNull: c.notNull && c.default !== undefined && !(d.dialect === "sqlite" && dynamic) }, { ...t, primaryKey: undefined }, d.dialect)
            await d.run(`ALTER TABLE ${quoteIdent(t.name)} ADD COLUMN ${col}`)
        }
    }
    if (before.get("whatsapp_audience_contacts")) await audiencePhoneUniquePerAudience(d)
    for (const s of schemaStatements(d.dialect)) await d.run(s)

    // starting rows for tables that were just created (settings singletons)
    for (const t of TABLES) {
        if (!t.seed || before.get(t.name)) continue
        for (const row of t.seed) await new Query(t.name, (spec) => run(spec, async () => d)).insert(row)
    }
}

/**
 * D15: whatsapp_audience_contacts.phone_number used to be unique across all audiences; now it is unique per audience
 * (a unique index in schema.ts). Drop the old constraint on databases created before. SQLite cannot drop a column
 * constraint, so the table is rebuilt once with the same rows (foreign keys off, so the sending log is kept).
 */
const audiencePhoneUniquePerAudience = async (d: Driver) => {
    const name = "whatsapp_audience_contacts"
    if (d.dialect === "postgres") {
        await d.run(`ALTER TABLE ${quoteIdent(name)} DROP CONSTRAINT IF EXISTS ${quoteIdent(`${name}_phone_number_key`)}`)
        return
    }
    const [row] = await d.all(`SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?`, [name])
    if (!/"phone_number"\s+TEXT\s+NOT NULL\s+UNIQUE/i.test(String(row?.sql ?? ""))) return
    const t = TABLES.find((x) => x.name === name)!
    const tmp = `${name}__d15`
    const create = createTable(t, "sqlite")[0]!.replace(`CREATE TABLE IF NOT EXISTS ${quoteIdent(name)}`, `CREATE TABLE ${quoteIdent(tmp)}`)
    const cols = Object.keys(t.columns).map(quoteIdent).join(", ")
    await d.run("PRAGMA foreign_keys = OFF")
    try {
        await d.run([
            "BEGIN",
            `DROP TABLE IF EXISTS ${quoteIdent(tmp)}`,
            create,
            `INSERT INTO ${quoteIdent(tmp)} (${cols}) SELECT ${cols} FROM ${quoteIdent(name)}`,
            `DROP TABLE ${quoteIdent(name)}`,
            `ALTER TABLE ${quoteIdent(tmp)} RENAME TO ${quoteIdent(name)}`,
            "COMMIT",
        ].join(";\n"))
    } catch (e) {
        await d.run("ROLLBACK").catch(() => {})
        throw e
    } finally {
        await d.run("PRAGMA foreign_keys = ON")
    }
}

const client = {
    /** Start a query on a table or view: getDb().from("wa_messages").select("*").eq("id", x) */
    from: (table: string) => new Query(table, (spec) => run(spec, getDriver)),
    /** Files on disk: getDb().storage.from("whatsapp-media").upload(path, bytes) */
    storage,
}

/** The app's database (and file storage). */
export const getDb = () => client
export type Db = typeof client

/** Check the database opens and answers. */
export const checkDatabase = async (): Promise<{ ok: true; dialect: string } | { ok: false; error: string }> => {
    try {
        const d = await getDriver()
        await d.all("SELECT 1 AS ok")
        return { ok: true, dialect: d.dialect }
    } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : String(e) }
    }
}
