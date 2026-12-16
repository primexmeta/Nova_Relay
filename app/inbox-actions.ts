"use server"

// Inbox server actions: anything that touches WhatsApp goes to the app's own /v1 API.
// Reads (conversations, messages, live updates) happen straight from the browser through /api/db and /api/realtime.

import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl } from "@/lib/whatsapp-auth"
import type { Channel, Conversation, Message } from "@/lib/inbox/types"

// The /v1 API runs in this same process: call it over loopback.
const workerUrl = internalApiUrl

async function callWorker<T>(path: string, body: unknown): Promise<T> {
    const token = await getAuthToken()
    if (!token) throw new Error("Could not sign the request to the app's API. Restart Nova Relay; if it keeps happening, run npm run doctor")
    let res: Response
    try {
        res = await fetch(`${workerUrl()}/v1${path}`, {
            method: "POST",
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify(body),
        })
    } catch {
        throw new Error(`The app's API did not answer at ${workerUrl()}. Restart Nova Relay and check the server log`)
    }
    const json = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(json?.message || json?.error || `The app's API returned ${res.status}`)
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
export async function sendInboxMessage(conversationId: string, text: string, clientRef: string, replyTo?: string | null) {
    await requireOwner()
    return wrap(() => callWorker<{ message: Message | null; wa_message_id: string | null }>("/inbox/send", { conversation_id: conversationId, text, client_ref: clientRef, reply_to: replyTo ?? undefined }))
}

/** Clears unread and sends the "seen" receipt on the channel. */
export async function markInboxRead(conversationId: string) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/read", { conversation_id: conversationId }))
}

/** Opens (or finds) a conversation with a number so you can write first. */
export async function startInboxConversation(channel: Channel, phone: string, name?: string) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/start", { channel, phone, name }))
}

/** Attachment from the composer: the file is forwarded to the worker as multipart. */
export async function sendInboxMedia(form: FormData) {
    await requireOwner()
    return wrap(async () => {
        const token = await getAuthToken()
        if (!token) throw new Error("Could not sign the request to the app's API. Restart Nova Relay; if it keeps happening, run npm run doctor")
        let res: Response
        try {
            res = await fetch(`${workerUrl()}/v1/inbox/media`, { method: "POST", cache: "no-store", headers: { Authorization: `Bearer ${token}` }, body: form })
        } catch {
            throw new Error(`The app's API did not answer at ${workerUrl()}. Restart Nova Relay and check the server log`)
        }
        const json = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(json?.message || json?.error || `The app's API returned ${res.status}`)
        return json as { message: Message | null; wa_message_id: string | null }
    })
}

/** Block / unblock the contact on WhatsApp (WhatsApp Web contact block). */
export async function setInboxBlocked(conversationId: string, blocked: boolean) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/block", { conversation_id: conversationId, blocked }))
}

/** Rename the contact or close / reopen the chat. */
export async function updateInboxConversation(conversationId: string, patch: { name?: string; status?: "open" | "closed"; labels?: string[] }) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/update", { conversation_id: conversationId, ...patch }))
}

/** WhatsApp Web only: seeds conversations from the phone's existing chats. */
export async function syncInboxChats() {
    await requireOwner()
    return wrap(() => callWorker<{ synced: number }>("/inbox/sync", {}))
}

/** WhatsApp Web only: loads up to `limit` of the chat's newest messages from the phone (older ones it had not shown). */
export async function loadInboxHistory(conversationId: string, limit: number) {
    await requireOwner()
    return wrap(() => callWorker<{ fetched: number; more: boolean }>("/inbox/history", { conversation_id: conversationId, limit }))
}

/** React to a message (empty emoji removes your reaction). */
export async function reactToInboxMessage(messageId: string, emoji: string) {
    await requireOwner()
    return wrap(() => callWorker<{ message: Message | null }>("/inbox/react", { message_id: messageId, emoji }))
}

/** Edit one of your own text messages (WhatsApp allows 15 minutes). */
export async function editInboxMessage(messageId: string, text: string) {
    await requireOwner()
    return wrap(() => callWorker<{ message: Message | null }>("/inbox/edit", { message_id: messageId, text }))
}

/** Delete a message for everyone (your own) or only here. */
export async function deleteInboxMessage(messageId: string, everyone: boolean) {
    await requireOwner()
    return wrap(() => callWorker<{ message?: Message | null; removed?: string }>("/inbox/delete", { message_id: messageId, everyone }))
}

/** Forward a message to another chat. */
export async function forwardInboxMessage(messageId: string, conversationId: string) {
    await requireOwner()
    return wrap(() => callWorker<{ ok: true }>("/inbox/forward", { message_id: messageId, conversation_id: conversationId }))
}

/** Shows "typing…" to the contact. */
export async function sendInboxTyping(conversationId: string) {
    await requireOwner()
    return wrap(() => callWorker<{ ok: true }>("/inbox/typing", { conversation_id: conversationId }))
}

export type ComposeInput =
    | { kind: "contact"; contact_conversation_id: string }
    | { kind: "poll"; question: string; options: string[]; multiple: boolean }
    | { kind: "event"; name: string; start: string; end?: string; description?: string; location?: string }

/** Sends a contact card, a poll or an event. */
export async function sendInboxCompose(conversationId: string, input: ComposeInput, clientRef?: string) {
    await requireOwner()
    return wrap(() => callWorker<{ message: Message }>("/inbox/compose", { conversation_id: conversationId, client_ref: clientRef, ...input }))
}

/** Re-reads the contact's names and profile photo from WhatsApp. */
export async function refreshInboxContact(conversationId: string, force = false) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation | null }>("/inbox/contact", { conversation_id: conversationId, force }))
}

export type ChatAction = "pin" | "unpin" | "archive" | "unarchive" | "mute" | "unmute" | "mark_unread" | "clear" | "delete" | "favorite" | "unfavorite" | "leave"

/** Chat options (pin, archive, mute, mark unread, clear, delete), done on WhatsApp too. */
export async function inboxChatAction(conversationId: string, action: ChatAction, hours?: number) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation?: Conversation | null; deleted?: string; cleared?: boolean }>("/inbox/chat", { conversation_id: conversationId, action, hours }))
}

/** Star or unstar a message. */
export async function starInboxMessage(messageId: string, starred: boolean) {
    await requireOwner()
    return wrap(() => callWorker<{ message: Message | null }>("/inbox/star", { message_id: messageId, starred }))
}

/** Delivered and read times of one of your messages. */
export async function inboxMessageInfo(messageId: string) {
    await requireOwner()
    return wrap(() => callWorker<{ sent_at: string; delivered_at: string | null; read_at: string | null; played_at: string | null }>("/inbox/info", { message_id: messageId }))
}

/** Groups you share with the contact. */
export type SenderInfo = { name: string | null; phone: string | null; avatar_url: string | null }

/** Photos, names and numbers of group members, by WhatsApp id. */
export async function inboxSenders(ids: string[]) {
    await requireOwner()
    return wrap(() => callWorker<{ senders: Record<string, SenderInfo> }>("/inbox/senders", { ids }))
}

export async function inboxContactProfile(conversationId: string) {
    await requireOwner()
    return wrap(() => callWorker<{ common_groups: { id: string; name: string; participants: number | null }[]; members?: { id: string; name: string; admin: boolean }[]; members_total?: number }>("/inbox/profile", { conversation_id: conversationId }))
}

/** A group member's profile: their chat when you have one, otherwise their details read live from WhatsApp. */
export type PersonProfile = {
    chat_id: string; name: string | null; push_name: string | null; phone: string | null; avatar_url: string | null
    about: string | null; about_set_at: string | null; is_business: boolean; is_self: boolean
    business_profile: { description: string | null; categories: string[]; email: string | null; websites: string[]; address: string | null } | null
    common_groups: { id: string; name: string; participants: number | null }[]
}

export async function inboxPerson(id: string) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation_id?: string; person?: PersonProfile }>("/inbox/person", { id }))
}

/** Opens (or creates) the private chat with a group member, by their WhatsApp id. */
export async function startInboxChatWith(chatId: string, pushName?: string | null, phone?: string | null) {
    await requireOwner()
    return wrap(() => callWorker<{ conversation: Conversation }>("/inbox/start", { chat_id: chatId, push_name: pushName ?? undefined, phone_number: phone ?? undefined }))
}
