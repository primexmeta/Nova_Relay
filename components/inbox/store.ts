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
    /** per conversation: the list's first-item index for the virtual list; drops only when rows land above the top */
    topIndex: Record<string, number>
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
    /** recently opened chats, newest first (their messages stay in memory) */
    recent: string[]

    setConversations: (rows: Conversation[]) => void
    upsertConversation: (row: Conversation) => void
    select: (id: string | null) => void
    setFilter: (f: Filter) => void
    setQuery: (q: string) => void
    prependMessages: (conversationId: string, rows: Message[], hasMore: boolean) => void
    /** newest page fetched again (a chat reopened, or the live connection came back): merge it, or start over after a gap */
    refreshLatest: (conversationId: string, rows: Message[], pageFull: boolean) => void
    upsertMessage: (row: Message) => void
    removeMessage: (conversationId: string, id: string) => void
    setLoading: (conversationId: string, v: boolean) => void
    setInfoOpen: (v: boolean) => void
    requestJump: (m: { id: string; created_at: string } | null) => void
    removeConversation: (id: string) => void
    clearMessages: (conversationId: string) => void
    clearUnread: (conversationId: string) => void
}

const byTime = (a: Message, b: Message) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)

export const START_INDEX = 1_000_000
/** chats whose messages stay in memory besides the open one */
const KEEP_CHATS = 8

const sameMessage = (a: Message, b: Message) =>
    a.id === b.id || (!!a.client_ref && a.client_ref === b.client_ref) || (!!a.wa_message_id && a.wa_message_id === b.wa_message_id)

/** How many rows now sit above the row that used to be first: what the virtual list must be told was prepended. */
const addedAbove = (before: Message[], after: Message[]): number => {
    const first = before[0]
    if (!first) return 0
    const i = after.findIndex((m) => sameMessage(m, first))
    return i > 0 ? i : 0
}

/** Merges one row into a list: same id, or same client_ref (optimistic bubble), or same wa id. */
const mergeInto = (list: Message[], row: Message): Message[] => {
    const i = list.findIndex((m) => sameMessage(m, row))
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
    topIndex: {},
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
    recent: [],

    setConversations: (rows) => set({ conversations: Object.fromEntries(rows.map((r) => [r.id, r])) }),
    upsertConversation: (row) =>
        set((s) => {
            // the open chat is being read right now; a stale unread from Realtime must not flash a badge
            const unread = row.id === s.selectedId && typeof document !== "undefined" && document.visibilityState === "visible" ? 0 : row.unread_count
            return { conversations: { ...s.conversations, [row.id]: { ...s.conversations[row.id], ...row, unread_count: unread } } }
        }),
    select: (id) => set((s) => {
        // keep the messages of the open chat and the few most recently opened; the rest are loaded again when opened
        const recent = [id, ...s.recent.filter((r) => r !== id)].filter((r): r is string => !!r).slice(0, KEEP_CHATS + 1)
        const keep = new Set(recent)
        const pick = <T,>(rec: Record<string, T>) => Object.fromEntries(Object.entries(rec).filter(([k]) => keep.has(k)))
        return {
            selectedId: id, infoOpen: id ? s.infoOpen : false, person: null, recent,
            messages: pick(s.messages), hasMore: pick(s.hasMore), topIndex: pick(s.topIndex), loading: pick(s.loading),
        }
    }),
    setInfoOpen: (infoOpen) => set(infoOpen ? { infoOpen } : { infoOpen, person: null }),
    requestJump: (jump) => set({ jump }),
    removeConversation: (id) =>
        set((s) => {
            const conversations = { ...s.conversations }
            delete conversations[id]
            const messages = { ...s.messages }, hasMore = { ...s.hasMore }, topIndex = { ...s.topIndex }
            delete messages[id]; delete hasMore[id]; delete topIndex[id]
            return {
                conversations, messages, hasMore, topIndex, recent: s.recent.filter((r) => r !== id),
                selectedId: s.selectedId === id ? null : s.selectedId, infoOpen: s.selectedId === id ? false : s.infoOpen,
            }
        }),
    clearMessages: (conversationId) => set((s) => ({
        messages: { ...s.messages, [conversationId]: [] },
        hasMore: { ...s.hasMore, [conversationId]: false },
        topIndex: { ...s.topIndex, [conversationId]: START_INDEX },
    })),
    setFilter: (filter) => set({ filter }),
    setQuery: (query) => set({ query }),
    prependMessages: (conversationId, rows, hasMore) =>
        set((s) => {
            const before = s.messages[conversationId] ?? []
            let list = before
            for (const r of rows) list = mergeInto(list, r)
            const top = (s.topIndex[conversationId] ?? START_INDEX) - addedAbove(before, list)
            return {
                messages: { ...s.messages, [conversationId]: list },
                hasMore: { ...s.hasMore, [conversationId]: hasMore },
                topIndex: { ...s.topIndex, [conversationId]: top },
            }
        }),
    refreshLatest: (conversationId, rows, pageFull) =>
        set((s) => {
            const held = s.messages[conversationId] ?? []
            const saved = held.filter((m) => !m.id.startsWith("tmp-"))
            const lastHeld = saved[saved.length - 1]
            // more new messages than one page since we last looked: what we hold no longer joins up, so start over
            if (!lastHeld || (pageFull && rows[0] && byTime(rows[0], lastHeld) > 0)) {
                return {
                    messages: { ...s.messages, [conversationId]: [...rows, ...held.filter((m) => m.id.startsWith("tmp-"))].sort(byTime) },
                    hasMore: { ...s.hasMore, [conversationId]: pageFull },
                    topIndex: { ...s.topIndex, [conversationId]: START_INDEX },
                }
            }
            // within the fetched window, a saved row that did not come back was deleted while we were away
            const from = rows[0]
            const ids = new Set(rows.map((r) => r.id))
            let list = from ? held.filter((m) => m.id.startsWith("tmp-") || ids.has(m.id) || byTime(m, from) < 0) : held
            for (const r of rows) list = mergeInto(list, r)
            const top = (s.topIndex[conversationId] ?? START_INDEX) - addedAbove(held, list)
            return { messages: { ...s.messages, [conversationId]: list }, topIndex: { ...s.topIndex, [conversationId]: top } }
        }),
    upsertMessage: (row) =>
        set((s) => {
            const before = s.messages[row.conversation_id] ?? []
            const list = mergeInto(before, row)
            const top = (s.topIndex[row.conversation_id] ?? START_INDEX) - addedAbove(before, list)
            return { messages: { ...s.messages, [row.conversation_id]: list }, topIndex: { ...s.topIndex, [row.conversation_id]: top } }
        }),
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
