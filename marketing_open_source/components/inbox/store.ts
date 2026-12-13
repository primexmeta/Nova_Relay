"use client"

import { create } from "zustand"
import type { Conversation, Message } from "@/lib/inbox/types"

export type Filter = "all" | "unread" | "favorites" | "groups" | "archived" | `list:${string}`

interface InboxState {
    conversations: Record<string, Conversation>
    selectedId: string | null
    /** messages per conversation, oldest → newest */
    messages: Record<string, Message[]>
    hasMore: Record<string, boolean>
    loading: Record<string, boolean>
    filter: Filter
    query: string
    /** Contact info panel open beside the chat */
    infoOpen: boolean
    /** a group member whose profile is open in the info panel (WhatsApp id), over the group's info */
    person: string | null
    openPerson: (id: string | null) => void
    /** chat wallpaper colour key, kept in this browser */
    chatTheme: string
    /** group members' photo, name and number, by WhatsApp id */
    senders: Record<string, { name: string | null; phone: string | null; avatar_url: string | null }>
    addSenders: (s: Record<string, { name: string | null; phone: string | null; avatar_url: string | null }>) => void
    setChatTheme: (t: string) => void
    /** a message another panel asked the chat to scroll to */
    jump: { id: string; created_at: string } | null

    setConversations: (rows: Conversation[]) => void
    upsertConversation: (row: Conversation) => void
    select: (id: string | null) => void
    setFilter: (f: Filter) => void
    setQuery: (q: string) => void
    prependMessages: (conversationId: string, rows: Message[], hasMore: boolean) => void
    upsertMessage: (row: Message) => void
    removeMessage: (conversationId: string, id: string) => void
    setLoading: (conversationId: string, v: boolean) => void
    setInfoOpen: (v: boolean) => void
    requestJump: (m: { id: string; created_at: string } | null) => void
    removeConversation: (id: string) => void
    clearMessages: (conversationId: string) => void
    clearUnread: (conversationId: string) => void
}

const byTime = (a: Message, b: Message) => a.created_at.localeCompare(b.created_at)

/** Merges one row into a list: same id, or same client_ref (optimistic bubble), or same wa id. */
const mergeInto = (list: Message[], row: Message): Message[] => {
    const i = list.findIndex((m) =>
        m.id === row.id ||
        (row.client_ref && m.client_ref === row.client_ref) ||
        (row.wa_message_id && m.wa_message_id === row.wa_message_id)
    )
    if (i === -1) return [...list, row].sort(byTime)
    const next = list.slice()
    next[i] = { ...next[i], ...row }
    return next
}

export const useInbox = create<InboxState>((set) => ({
    conversations: {},
    selectedId: null,
    messages: {},
    hasMore: {},
    loading: {},
    filter: "all",
    query: "",
    infoOpen: false,
    person: null,
    openPerson: (person) => set((s) => ({ person, infoOpen: person ? true : s.infoOpen })),
    senders: {},
    addSenders: (more) => set((s) => ({ senders: { ...s.senders, ...more } })),
    chatTheme: typeof window === "undefined" ? "default" : localStorage.getItem("inbox-chat-theme") ?? "default",
    setChatTheme: (chatTheme) => { try { localStorage.setItem("inbox-chat-theme", chatTheme) } catch { /* private mode */ } set({ chatTheme }) },
    jump: null,

    setConversations: (rows) => set({ conversations: Object.fromEntries(rows.map((r) => [r.id, r])) }),
    upsertConversation: (row) =>
        set((s) => {
            // the open chat is being read right now; a stale unread from Realtime must not flash a badge
            const unread = row.id === s.selectedId && typeof document !== "undefined" && document.visibilityState === "visible" ? 0 : row.unread_count
            return { conversations: { ...s.conversations, [row.id]: { ...s.conversations[row.id], ...row, unread_count: unread } } }
        }),
    select: (id) => set((s) => ({ selectedId: id, infoOpen: id ? s.infoOpen : false, person: null })),
    setInfoOpen: (infoOpen) => set(infoOpen ? { infoOpen } : { infoOpen, person: null }),
    requestJump: (jump) => set({ jump }),
    removeConversation: (id) =>
        set((s) => {
            const conversations = { ...s.conversations }
            delete conversations[id]
            return { conversations, selectedId: s.selectedId === id ? null : s.selectedId, infoOpen: s.selectedId === id ? false : s.infoOpen }
        }),
    clearMessages: (conversationId) => set((s) => ({ messages: { ...s.messages, [conversationId]: [] }, hasMore: { ...s.hasMore, [conversationId]: false } })),
    setFilter: (filter) => set({ filter }),
    setQuery: (query) => set({ query }),
    prependMessages: (conversationId, rows, hasMore) =>
        set((s) => {
            let list = s.messages[conversationId] ?? []
            for (const r of rows) list = mergeInto(list, r)
            return { messages: { ...s.messages, [conversationId]: list }, hasMore: { ...s.hasMore, [conversationId]: hasMore } }
        }),
    upsertMessage: (row) =>
        set((s) => ({ messages: { ...s.messages, [row.conversation_id]: mergeInto(s.messages[row.conversation_id] ?? [], row) } })),
    removeMessage: (conversationId, id) =>
        set((s) => ({ messages: { ...s.messages, [conversationId]: (s.messages[conversationId] ?? []).filter((m) => m.id !== id) } })),
    setLoading: (conversationId, v) => set((s) => ({ loading: { ...s.loading, [conversationId]: v } })),
    clearUnread: (conversationId) =>
        set((s) => {
            const c = s.conversations[conversationId]
            return c ? { conversations: { ...s.conversations, [conversationId]: { ...c, unread_count: 0 } } } : {}
        }),
}))

/** Conversation list in display order, filtered. */
export const selectVisible = (s: InboxState): Conversation[] => {
    const q = s.query.trim().toLowerCase()
    return Object.values(s.conversations)
        // archived chats live under their own filter, as on the phone
        .filter((c) => (s.filter === "archived" ? c.archived : !c.archived || !!q))
        .filter((c) => (s.filter === "unread" ? c.unread_count > 0 : s.filter === "favorites" ? c.favorite : s.filter === "groups" ? c.is_group : s.filter.startsWith("list:") ? c.labels.includes(s.filter.slice(5)) : true))
        .filter((c) => !q || [c.custom_name, c.name, c.push_name].some((n) => (n ?? "").toLowerCase().includes(q)) || (!!c.phone && !!q.replace(/\D/g, "") && c.phone.includes(q.replace(/\D/g, ""))) || (c.last_message_text ?? "").toLowerCase().includes(q))
        // pinned chats first, then newest
        .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.last_message_at ?? "").localeCompare(a.last_message_at ?? ""))
}

/** Every list name in use, A to Z. */
export const selectLists = (s: { conversations: Record<string, Conversation> }) =>
    [...new Set(Object.values(s.conversations).flatMap((c) => c.labels ?? []))].sort((a, b) => a.localeCompare(b))
