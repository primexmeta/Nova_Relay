"use server"

// Inbox server actions: anything that touches a WhatsApp channel goes to the worker.
// Reads (conversations, messages, realtime) happen straight from the browser via Supabase.

import { requireUser } from "@/lib/require-user"
import { getAuthToken } from "@/lib/whatsapp-auth"
import type { Channel, Conversation, Message } from "@/lib/inbox/types"

const workerUrl = () => (process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:3001").replace(/\/+$/, "")

async function callWorker<T>(path: string, body: unknown): Promise<T> {
    const token = await getAuthToken()
    if (!token) throw new Error("Could not authenticate with the worker — check WhatsApp API settings")
    let res: Response
    try {
        res = await fetch(`${workerUrl()}/v1${path}`, {
            method: "POST",
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify(body),
        })
    } catch {
        throw new Error(`Worker is not reachable at ${workerUrl()}`)
    }
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json?.error || `Worker returned ${res.status}`)
    return json as T
}

type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

const wrap = async <T>(fn: () => Promise<T>): Promise<Result<T>> => {
    try {
        return { ok: true, ...(await fn()) }
    } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Request failed" }
    }
}

/** Sends a text on the conversation's channel. `clientRef` ties the stored row to the optimistic bubble. */
export async function sendInboxMessage(conversationId: string, text: string, clientRef: string) {
    await requireUser()
    return wrap(() => callWorker<{ message: Message | null; wa_message_id: string | null }>("/inbox/send", { conversation_id: conversationId, text, client_ref: clientRef }))
}

/** Clears unread and sends the "seen" receipt on the channel. */
export async function markInboxRead(conversationId: string) {
    await requireUser()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/read", { conversation_id: conversationId }))
}

/** Opens (or finds) a conversation with a number so you can write first. */
export async function startInboxConversation(channel: Channel, phone: string, name?: string) {
    await requireUser()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/start", { channel, phone, name }))
}

/** Attachment from the composer: the file is forwarded to the worker as multipart (Meta: upload → send by id). */
export async function sendInboxMedia(form: FormData) {
    await requireUser()
    return wrap(async () => {
        const token = await getAuthToken()
        if (!token) throw new Error("Could not authenticate with the worker — check WhatsApp API settings")
        let res: Response
        try {
            res = await fetch(`${workerUrl()}/v1/inbox/media`, { method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${token}` }, body: form })
        } catch {
            throw new Error(`Worker is not reachable at ${workerUrl()}`)
        }
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json?.error || `Worker returned ${res.status}`)
        return json as { message: Message | null; wa_message_id: string | null }
    })
}

/** Block / unblock the contact on its channel (Meta block_users / WhatsApp Web contact block). */
export async function setInboxBlocked(conversationId: string, blocked: boolean) {
    await requireUser()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/block", { conversation_id: conversationId, blocked }))
}

/** Rename the contact or close / reopen the chat. */
export async function updateInboxConversation(conversationId: string, patch: { name?: string; status?: "open" | "closed" }) {
    await requireUser()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/update", { conversation_id: conversationId, ...patch }))
}

/** WhatsApp Web only: seeds conversations from the phone's existing chats. */
export async function syncInboxChats() {
    await requireUser()
    return wrap(() => callWorker<{ synced: number }>("/inbox/sync", {}))
}
