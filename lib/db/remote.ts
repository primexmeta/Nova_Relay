/* eslint-disable @typescript-eslint/no-explicit-any -- rows a caller has not typed default to any, as in supabase-js */
// The database from the browser: the same query chain as on the server, posted to /api/db (owner session cookie), and
// live row changes from /api/realtime. One EventSource per page carries every subscription.

import { Query, badResult, type DbResult, type QuerySpec } from "./builder"

export type ChangePayload<T = Record<string, unknown>> = {
    table: string
    eventType: "INSERT" | "UPDATE" | "DELETE"
    new: T
    old: Partial<T>
}

type Listener = { table: string; event: string; filter?: { col: string; value: string }; cb: (p: ChangePayload<any>) => void }

const exec = async (spec: QuerySpec): Promise<DbResult<any>> => {
    try {
        const res = await fetch("/api/db", {
            method: "POST",
            headers: { "content-type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify(spec),
        })
        return (await res.json()) as DbResult<any>
    } catch (e) {
        return badResult(e)
    }
}

// ── live changes ─────────────────────────────────────────────────────────────────────────────────────────────────

const channels = new Set<Channel>()
let source: EventSource | null = null
let sourceTables = ""
let retry: ReturnType<typeof setTimeout> | null = null
let retryDelay = 2_000

const reconnect = (force = false) => {
    const tables = [...new Set([...channels].flatMap((c) => c.listeners.map((l) => l.table)))].sort().join(",")
    if (!force && tables === sourceTables && source) return
    if (retry) { clearTimeout(retry); retry = null }
    source?.close()
    source = null
    sourceTables = tables
    if (!tables) return
    const es = new EventSource(`/api/realtime?tables=${encodeURIComponent(tables)}`)
    source = es
    let opened = false
    // Changes sent while the stream was down are not replayed: when it opens again, every channel catches up.
    es.onopen = () => {
        retryDelay = 2_000
        if (opened || force) for (const ch of channels) ch.resync()
        opened = true
    }
    es.onerror = () => {
        // the browser retries dropped connections itself; one it gave up on (an error answer) is retried here, slower each time
        if (es.readyState !== EventSource.CLOSED || source !== es) return
        retry = setTimeout(() => reconnect(true), retryDelay)
        retryDelay = Math.min(retryDelay * 2, 60_000)
    }
    es.onmessage = (msg) => {
        let e: ChangePayload
        try { e = JSON.parse(msg.data) as ChangePayload } catch { return }
        for (const ch of channels) {
            for (const l of ch.listeners) {
                if (l.table !== e.table || (l.event !== "*" && l.event !== e.eventType)) continue
                const row = (e.eventType === "DELETE" ? e.old : e.new) as Record<string, unknown>
                if (l.filter && String(row?.[l.filter.col]) !== l.filter.value) continue
                l.cb(e)
            }
        }
    }
}

export class Channel {
    listeners: Listener[] = []
    private resyncs: (() => void)[] = []
    constructor(public name: string) {}
    /** Called when the live connection comes back after a break: fetch again whatever this channel shows. */
    onResync(cb: () => void) {
        this.resyncs.push(cb)
        return this
    }
    resync() {
        for (const cb of this.resyncs) cb()
    }
    /** on("postgres_changes", { event: "*", table: "wa_messages", filter: "conversation_id=eq.<id>" }, cb) */
    on(_type: "postgres_changes", opts: { event?: string; schema?: string; table: string; filter?: string }, cb: (p: ChangePayload<any>) => void) {
        const m = opts.filter?.match(/^([a-zA-Z_][a-zA-Z0-9_]*)=eq\.(.*)$/)
        this.listeners.push({ table: opts.table, event: opts.event ?? "*", filter: m ? { col: m[1]!, value: m[2]! } : undefined, cb })
        return this
    }
    subscribe() {
        channels.add(this)
        reconnect()
        return this
    }
    unsubscribe() {
        channels.delete(this)
        reconnect()
    }
}

export type DbClient = {
    from: (table: string) => Query
    channel: (name: string) => Channel
    removeChannel: (c: Channel) => void
}

/** The browser's database client. */
export const createDbClient = (): DbClient => ({
    from: (table) => new Query(table, exec),
    channel: (name) => new Channel(name),
    removeChannel: (c) => c.unsubscribe(),
})
