// Work the database used to do in triggers, done by the query layer after it writes, so it behaves the same on
// SQLite and Postgres:
//   - a new chat message updates its conversation's preview, time, ticks, sender and unread count
//   - a message's new delivery status moves the conversation's ticks when it is the latest message
//   - a campaign for a group audience gets one pending send per group
//   - a queued API message is spaced out with the configured random cooldown
// (updated_at is set by the query layer on every update.)

import { randomInt } from "node:crypto"
import { quoteIdent as q } from "./ddl"
import type { Driver, Row } from "./driver"
import { rowFromDb, toDb } from "./convert"
import { emitChange } from "./events"
import { columnTypes } from "./schema"
import { looksLikeBase64 } from "../inbox/message-text"

const PREVIEW: Record<string, string> = {
    image: "📷 Photo",
    video: "🎥 Video",
    audio: "🎤 Voice message",
    document: "📄 Document",
    sticker: "Sticker",
    location: "📍 Location",
    text: "",
}

const nowIso = () => new Date().toISOString()

/** Re-read rows after a hook changed them and publish the change. */
const publish = async (d: Driver, table: string, where: string, params: unknown[], before: Row[]) => {
    const types = columnTypes(table)!
    const rows = (await d.all(`SELECT * FROM ${q(table)} WHERE ${where}`, params)).map((r) => rowFromDb(r, types, d.dialect))
    const old = new Map(before.map((r) => [r.id, r]))
    for (const r of rows) emitChange({ table, eventType: "UPDATE", new: r, old: old.get(r.id) ?? {} })
}

/** State shared by the rows of one insert, so rows of a batch are spaced from each other too. */
export type InsertBatch = { lastExecAt?: number }

export const beforeInsert = async (table: string, row: Row, d: Driver, batch: InsertBatch = {}): Promise<Row> => {
    if (table !== "whatsapp_inbox_messages") return row
    const out = { ...row }
    // WhatsApp's id, copied out of the raw message so it can be indexed
    const raw = out.raw_data as { id?: unknown } | null | undefined
    if (out.wa_message_id === undefined && raw && typeof raw === "object" && raw.id !== undefined) {
        const id = raw.id as { _serialized?: string } | string
        out.wa_message_id = typeof id === "string" ? id : id?._serialized ?? null
    }
    // only messages waiting to be sent are spaced out; a received message must not push back the outgoing queue
    const status = out.status ?? "pending"
    if (status !== "pending") return out
    // a send scheduled for later keeps its time
    const asked = out.execution_time ? new Date(String(out.execution_time)).getTime() : NaN
    if (Number.isFinite(asked) && asked > Date.now() + 1000) return out
    // otherwise: a random cooldown after the latest scheduled send (or the previous row of this batch)
    const [s] = await d.all(`SELECT cooldown_min_seconds AS lo, cooldown_max_seconds AS hi FROM whatsapp_api_settings LIMIT 1`)
    const lo = Number(s?.lo ?? 2)
    const hi = Math.max(Number(s?.hi ?? 5), lo)
    const wait = randomInt(lo, hi + 1) * 1000
    const [last] = await d.all(`SELECT execution_time AS t FROM whatsapp_inbox_messages WHERE execution_time IS NOT NULL AND status = 'pending' ORDER BY execution_time DESC LIMIT 1`)
    const lastAt = Math.max(last?.t ? new Date(String(last.t)).getTime() : 0, batch.lastExecAt ?? 0)
    const at = Math.max(lastAt, Date.now()) + wait
    batch.lastExecAt = at
    out.execution_time = new Date(at).toISOString()
    return out
}

export const afterWrite = async (table: string, eventType: "INSERT" | "UPDATE", row: Row, old: Row | null, d: Driver) => {
    if (table === "wa_messages") {
        if (eventType === "INSERT") await messageInserted(row, d)
        else if (old && old.status !== row.status) await messageStatusChanged(row, d)
    } else if (table === "whatsapp_campaigns" && eventType === "INSERT") {
        await seedGroupSends(row, d)
    }
}

const messageInserted = async (m: Row, d: Driver) => {
    const types = columnTypes("wa_conversations")!
    const conv = (await d.all(`SELECT * FROM wa_conversations WHERE id = ?`, [m.conversation_id])).map((r) => rowFromDb(r, types, d.dialect))[0]
    if (!conv) return
    const createdAt = String(m.created_at)
    if (conv.last_message_at && createdAt < String(conv.last_message_at)) return // an older message arriving late
    const body = m.body && !(String(m.type) !== "text" && looksLikeBase64(String(m.body))) ? String(m.body) : null
    const text = m.deleted_at ? "This message was deleted" : body || (PREVIEW[String(m.type)] ?? "Message")
    const incoming = m.direction === "in"
    await d.run(
        `UPDATE wa_conversations SET last_message_text = ?, last_message_at = ?, last_message_direction = ?, last_message_status = ?,
            last_message_sender = ?, unread_count = unread_count + ?, status = 'open', updated_at = ? WHERE id = ?`,
        [text, createdAt, m.direction, m.status, incoming ? (m.sender_name ?? null) : null, incoming ? 1 : 0, nowIso(), m.conversation_id],
    )
    await publish(d, "wa_conversations", "id = ?", [m.conversation_id], [conv])
}

const messageStatusChanged = async (m: Row, d: Driver) => {
    const types = columnTypes("wa_conversations")!
    const conv = (await d.all(`SELECT * FROM wa_conversations WHERE id = ?`, [m.conversation_id])).map((r) => rowFromDb(r, types, d.dialect))[0]
    if (!conv || String(conv.last_message_at) !== String(m.created_at) || conv.last_message_status === m.status) return
    await d.run(`UPDATE wa_conversations SET last_message_status = ? WHERE id = ?`, [m.status, m.conversation_id])
    await publish(d, "wa_conversations", "id = ?", [m.conversation_id], [conv])
}

const seedGroupSends = async (c: Row, d: Driver) => {
    if (!c.audience_id) return
    const [aud] = await d.all(`SELECT is_group FROM whatsapp_audiences WHERE id = ?`, [c.audience_id])
    if (!aud || !(aud.is_group === true || aud.is_group === 1)) return
    const groups = await d.all(`SELECT id FROM whatsapp_groups WHERE audience_id = ?`, [c.audience_id])
    const now = nowIso()
    for (const g of groups) {
        await d.run(`INSERT INTO whatsapp_group_sending_log (campaign_id, group_id, status, created_at, updated_at) VALUES (?, ?, 'pending', ?, ?)`, [
            c.id, g.id, toDb(now, "ts", d.dialect), toDb(now, "ts", d.dialect),
        ])
    }
}
