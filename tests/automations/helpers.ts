// Shared bits for the automation tests: a recording fake WhatsApp sender and small DB writers.
// Each test file gets its own throwaway SQLite database (tests/setup-data-dir.ts); nothing is ever sent.
import { getDb } from "../../lib/db"
import type { ChatSender } from "../../server/channels/types"

export type Sent = { chatId: string; text: string }

export const fakeSender = (opts: { failFor?: (chatId: string) => boolean } = {}) => {
    const sent: Sent[] = []
    const sender: ChatSender = {
        channel: "web",
        async sendText(chatId, text) {
            if (opts.failFor?.(chatId)) throw new Error("WhatsApp is not connected")
            sent.push({ chatId, text })
            return { id: `msg-${sent.length}` }
        },
        async sendMediaUrl(chatId, _url, caption) {
            sent.push({ chatId, text: caption ?? "" })
            return {}
        },
        async sendMenu(chatId, title) {
            sent.push({ chatId, text: title })
            return {}
        },
        async react() {},
        async sendMediaBytes(chatId, _file, caption) {
            sent.push({ chatId, text: caption ?? "" })
            return {}
        },
        async setBlocked() {},
    }
    return { sender, sent }
}

export const setCard = async (key: string, config: unknown, enabled = true) => {
    const { error } = await getDb().from("automations").upsert({ key, enabled, channel: "web", config, updated_at: new Date().toISOString() })
    if (error) throw new Error(error.message)
}

/** An inbound message from `chatId` at `iso` (feeds the wa_contact_last_inbound view). */
export const inbound = async (chatId: string, iso: string, body = "hi") => {
    const { error } = await getDb().from("whatsapp_inbox_messages").insert({ to_number: chatId, message_body: body, status: "received", timestamp: iso })
    if (error) throw new Error(error.message)
}

export const optOut = async (chatId: string) => {
    const { error } = await getDb().from("opted_out_contacts").insert({ platform: "whatsapp", contact_identifier: chatId })
    if (error) throw new Error(error.message)
}

export const rows = async <T>(table: string, filter?: Record<string, unknown>): Promise<T[]> => {
    let q = getDb().from(table).select("*")
    for (const [k, v] of Object.entries(filter ?? {})) q = q.eq(k, v)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    return (data ?? []) as T[]
}

export const hoursAgo = (now: Date, h: number) => new Date(now.getTime() - h * 3_600_000).toISOString()
