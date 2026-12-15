// Values in and out of the database, by column type, so callers see the same JavaScript values on SQLite and Postgres:
// booleans as true/false, JSON and arrays as objects, timestamps as ISO strings ("2026-01-02T03:04:05.678Z").

import type { Dialect } from "./ddl"
import type { ColType } from "./schema"

/** Any timestamp-ish value as ISO-8601 UTC; 'infinity' (muted forever) and unparsable text pass through unchanged. */
export const toIso = (v: unknown): unknown => {
    if (v === null || v === undefined) return v
    if (v instanceof Date) return v.toISOString()
    if (typeof v === "number") return new Date(v).toISOString()
    if (typeof v === "string") {
        if (v === "infinity" || v === "-infinity" || v === "now()") return v === "now()" ? new Date().toISOString() : v
        const t = Date.parse(v)
        return Number.isNaN(t) ? v : new Date(t).toISOString()
    }
    return v
}

export const toDb = (v: unknown, type: ColType | undefined, d: Dialect): unknown => {
    if (v === undefined) return null
    if (v === null) return null
    switch (type) {
        case "bool":
            return d === "sqlite" ? (v ? 1 : 0) : !!v
        case "json":
            return JSON.stringify(v)
        case "text[]":
            return d === "sqlite" ? JSON.stringify(v ?? []) : v
        case "ts":
            return toIso(v)
        case "int":
        case "bigint":
        case "real":
            return typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v)) ? Number(v) : v
        default:
            if (typeof v === "object" && !(v instanceof Date)) return JSON.stringify(v)
            return typeof v === "boolean" && d === "sqlite" ? (v ? 1 : 0) : v
    }
}

export const fromDb = (v: unknown, type: ColType | undefined, d: Dialect): unknown => {
    if (v === null || v === undefined) return null
    if (d === "postgres") return type === "ts" ? toIso(v) : v
    switch (type) {
        case "bool":
            return v === 1 || v === true || v === "1"
        case "json":
        case "text[]":
            if (typeof v !== "string") return v
            try {
                return JSON.parse(v)
            } catch {
                return v
            }
        default:
            return v
    }
}

export const rowFromDb = (row: Record<string, unknown>, types: Record<string, ColType>, d: Dialect) => {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(row)) out[k] = fromDb(v, types[k], d)
    return out
}
