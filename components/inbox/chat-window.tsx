"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso"
import type { DbClient } from "@/lib/db/remote"
import { toast } from "sonner"
import {
    ArrowDown, ArrowLeft, BadgeCheck, Ban, Bell, BellOff, Check, CheckCircle2, CheckSquare, Copy, FileText, Forward, Heart, HeartOff, Info,
    ListPlus, Loader2, LogOut, Mic, MinusCircle, MoreVertical, Palette, Pencil, Pin, PinOff, Plus, Search, SendHorizontal, ShieldCheck, Smile, Star,
    StarOff, Trash2, Upload, X, XCircle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
    DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useShallow } from "zustand/react/shallow"
import {
    deleteInboxMessage, editInboxMessage, forwardInboxMessage, inboxMessageInfo, loadInboxHistory, markInboxRead, reactToInboxMessage, refreshInboxContact, sendInboxMedia, sendInboxCompose, inboxSenders,
    sendInboxMessage, sendInboxTyping, setInboxBlocked, starInboxMessage,
} from "@/app/inbox-actions"
import {
    MEDIA_LIMITS, MESSAGE_COLS, MESSAGE_PAGE, dayLabel, displayName, formatBytes, isMuted, mediaKindOfMime, previewOf, profileNameHint, timeLabel,
    type Conversation, type Message,
} from "@/lib/inbox/types"
import { START_INDEX, selectLists, selectVisible, useInbox } from "./store"
import { QueuedBubbles, useQueuedMessages } from "./queued-messages"
import { ChatAiNote, ChatAiPill, useChatAi } from "./chat-ai-toggle"
import { MessageBubble, type BubbleActions } from "./message-bubble"
import { AttachMenu } from "./attach-menu"
import type { ComposeInput } from "@/app/inbox-actions"
import { ContactAvatar } from "./contact-avatar"
import { EmojiPicker } from "./emoji-picker"
import { useChatOptions } from "./chat-options"

// Virtuoso needs a stable, large "first index" so older pages can be prepended.
const EMPTY: Message[] = []

export function ChatWindow({ db }: { db: DbClient }) {
    const selectedId = useInbox((s) => s.selectedId)
    const conversation = useInbox((s) => (s.selectedId ? s.conversations[s.selectedId] : undefined))
    const messages = useInbox((s) => (s.selectedId ? s.messages[s.selectedId] : undefined)) ?? EMPTY
    const hasMore = useInbox((s) => (s.selectedId ? s.hasMore[s.selectedId] : undefined))
    const loading = useInbox((s) => (s.selectedId ? s.loading[s.selectedId] : false))
    const prependMessages = useInbox((s) => s.prependMessages)
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const removeMessage = useInbox((s) => s.removeMessage)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const setLoading = useInbox((s) => s.setLoading)
    const clearUnread = useInbox((s) => s.clearUnread)
    const select = useInbox((s) => s.select)
    const virtuoso = useRef<VirtuosoHandle>(null)

    const [replyTo, setReplyTo] = useState<Message | null>(null)
    const [editing, setEditing] = useState<Message | null>(null)
    const [deleting, setDeleting] = useState<Message | null>(null)
    const [forwarding, setForwarding] = useState<Message | Message[] | null>(null)
    // "Select messages": ids of the picked messages, null when not selecting
    const [picked, setPicked] = useState<Set<string> | null>(null)
    const chatTheme = useInbox((s) => s.chatTheme)
    const senders = useInbox((s) => s.senders)
    const addSenders = useInbox((s) => s.addSenders)
    const askedSenders = useRef(new Set<string>())
    const [lightbox, setLightbox] = useState<string | null>(null)
    const [infoFor, setInfoFor] = useState<Message | null>(null)
    const jump = useInbox((s) => s.jump)
    const requestJump = useInbox((s) => s.requestJump)
    const [searchOpen, setSearchOpen] = useState(false)
    const [highlight, setHighlight] = useState("")
    const [flashId, setFlashId] = useState<string | null>(null)
    const [atBottom, setAtBottom] = useState(true)
    // true from opening a chat until the person scrolls: keeps the view on the newest message while pictures and older
    // pages load and change the list's height
    const pinned = useRef(true)
    const scroller = useRef<HTMLElement | null>(null)
    /** to the very end of the list, the last message sitting just above the input box: scrolls the scroller itself (an
     *  index can land short while a picture or link preview is still growing), again on the next frames */
    // what the AI assistant, the API or MCP queued for this person: shown under the last message with a countdown
    const queued = useQueuedMessages(db, conversation && !conversation.is_group ? conversation.phone ?? conversation.chat_id : null)
    // bot replies (AI, FAQ, flows) for this person: header pill and the note above the message box
    const chatAi = useChatAi(conversation && !conversation.is_group ? conversation.phone ?? conversation.chat_id : null)
    const toBottom = useCallback(() => {
        const go = () => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; else virtuoso.current?.scrollToIndex({ index: "LAST", align: "end" }) }
        go(); requestAnimationFrame(() => { go(); requestAnimationFrame(go) })
    }, [])
    const [dragging, setDragging] = useState(false)
    const [droppedFile, setDroppedFile] = useState<File | null>(null)

    const refreshLatest = useInbox((s) => s.refreshLatest)
    const topIndex = useInbox((s) => (s.selectedId ? s.topIndex[s.selectedId] : undefined)) ?? START_INDEX

    /** The page of messages older than `before` (newest page when absent). Ordered by time then id, so rows that share
     *  the boundary's timestamp are neither skipped nor repeated. */
    const loadPage = useCallback(async (conversationId: string, before?: string) => {
        setLoading(conversationId, true)
        const held = useInbox.getState().messages[conversationId] ?? []
        const ties = before ? held.filter((m) => m.created_at === before).length : 0
        let q = db.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId)
            .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(MESSAGE_PAGE + ties)
        if (before) q = q.lte("created_at", before)
        const { data } = await q
        const heldIds = new Set(held.map((m) => m.id))
        const rows = ((data ?? []) as Message[]).filter((m) => !heldIds.has(m.id)).reverse()
        prependMessages(conversationId, rows, rows.length >= MESSAGE_PAGE)
        setLoading(conversationId, false)
        return rows
    }, [db, prependMessages, setLoading])

    /** How far back each WhatsApp Web chat was asked for on the phone, and whether the phone has more. */
    const phoneHistory = useRef(new Map<string, { asked: number; more: boolean }>())

    /** Older messages from the phone (WhatsApp Web shows only the newest until asked), then the page above the oldest
     *  held. Returns true when it added any. */
    const olderFromPhone = useCallback(async (conversationId: string) => {
        const conv = useInbox.getState().conversations[conversationId]
        const held = useInbox.getState().messages[conversationId] ?? []
        const known = phoneHistory.current.get(conversationId) ?? { asked: 0, more: true }
        if (conv?.channel !== "web" || !known.more) return false
        const limit = Math.max(known.asked, held.length) + 100
        phoneHistory.current.set(conversationId, { asked: limit, more: false }) // no second request while this one runs
        setLoading(conversationId, true)
        const r = await loadInboxHistory(conversationId, limit)
        setLoading(conversationId, false)
        if (!r.ok) {
            phoneHistory.current.set(conversationId, known) // not connected, or the phone did not answer: try again later
            return false
        }
        phoneHistory.current.set(conversationId, { asked: limit, more: r.more })
        if (!r.fetched) return false
        const oldest = (useInbox.getState().messages[conversationId] ?? [])[0]
        const rows = await loadPage(conversationId, oldest?.created_at)
        return rows.length > 0
    }, [loadPage, setLoading])

    /** Scrolled to the top: the next page from the inbox, or, when it has no more, from the phone. */
    const loadOlder = useCallback(async (conversationId: string) => {
        const st = useInbox.getState()
        if (st.loading[conversationId]) return
        const first = (st.messages[conversationId] ?? [])[0]
        if (st.hasMore[conversationId] && first) await loadPage(conversationId, first.created_at)
        else await olderFromPhone(conversationId)
    }, [loadPage, olderFromPhone])

    /** Fetch the newest page again and merge it: messages that arrived (or changed) while this chat was not open. */
    const catchUp = useCallback(async (conversationId: string) => {
        const { data } = await db.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId)
            .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(MESSAGE_PAGE)
        if (!data) return
        const rows = (data as Message[]).reverse()
        refreshLatest(conversationId, rows, rows.length === MESSAGE_PAGE)
    }, [db, refreshLatest])

    // open a chat: first page, or what changed since it was last open; mark as read; fetch the contact's latest name and photo
    useEffect(() => {
        if (!selectedId) return
        // eslint-disable-next-line react-hooks/set-state-in-effect -- clears per-chat UI state when another chat is opened
        setReplyTo(null); setEditing(null); setSearchOpen(false); setHighlight(""); setPicked(null); setAtBottom(true)
        pinned.current = true
        // first open: the inbox's newest page, and the phone's older messages when the inbox holds only a few
        if (hasMore === undefined) void loadPage(selectedId).then((rows) => { if (rows.length < MESSAGE_PAGE) void olderFromPhone(selectedId) })
        else void catchUp(selectedId)
        if (conversation && conversation.unread_count > 0) {
            clearUnread(selectedId)
            markInboxRead(selectedId)
        }
        refreshInboxContact(selectedId).then((r) => { if (r.ok && r.conversation) upsertConversation(r.conversation) })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId])

    // live updates for the open chat only
    useEffect(() => {
        if (!selectedId) return
        const channel = db
            .channel(`wa-messages-${selectedId}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "wa_messages", filter: `conversation_id=eq.${selectedId}` }, (payload) => {
                if (payload.eventType === "DELETE") {
                    const old = payload.old as Partial<Message>
                    if (old?.id) removeMessage(selectedId, old.id)
                    return
                }
                const row = payload.new as Message
                upsertMessage(row)
                if (payload.eventType === "INSERT" && row.direction === "in" && document.visibilityState === "visible") {
                    clearUnread(selectedId)
                    markInboxRead(selectedId)
                }
            })
            // the live connection dropped and came back (sleep, network, restart): fetch what it missed
            .onResync(() => { void catchUp(selectedId) })
            .subscribe()
        return () => { db.removeChannel(channel) }
    }, [db, selectedId, upsertMessage, removeMessage, clearUnread, catchUp])

    // group chats: photo and number of each sender, fetched once per person
    useEffect(() => {
        if (!conversation?.is_group) return
        const ids = [...new Set(messages.map((m) => m.sender_id).filter((x): x is string => !!x))].filter((id) => !askedSenders.current.has(id))
        if (!ids.length) return
        ids.forEach((id) => askedSenders.current.add(id))
        for (let i = 0; i < ids.length; i += 100) inboxSenders(ids.slice(i, i + 100)).then((r) => { if (r.ok) addSenders(r.senders) })
    }, [conversation?.is_group, messages, addSenders])

    /** Scrolls to a message, loading older pages until it is in the list. */
    const jumpTo = useCallback(async (find: (m: Message) => boolean, olderThan?: string) => {
        if (!selectedId) return
        pinned.current = false
        let list = useInbox.getState().messages[selectedId] ?? []
        for (let page = 0; page < 25 && !list.some(find); page++) {
            if (!useInbox.getState().hasMore[selectedId] || !list[0]) break
            if (olderThan && list[0].created_at <= olderThan) break
            await loadPage(selectedId, list[0].created_at)
            list = useInbox.getState().messages[selectedId] ?? []
        }
        const index = list.findIndex(find)
        if (index === -1) { toast.info("That message is no longer in this chat"); return }
        setTimeout(() => {
            virtuoso.current?.scrollToIndex({ index, align: "center", behavior: "smooth" })
            setFlashId(list[index]!.id)
            setTimeout(() => setFlashId(null), 1600)
        }, 50)
    }, [selectedId, loadPage])

    useEffect(() => {
        if (!jump) return
        requestJump(null)
        void jumpTo((x) => x.id === jump.id, jump.created_at)
    }, [jump, requestJump, jumpTo])

    const actions: BubbleActions = useMemo(() => ({
        onReply: (m) => { setEditing(null); setReplyTo(m) },
        onReact: async (m, emoji) => {
            const prev = m.reactions ?? {}
            const next = { ...prev }
            if (emoji) next.me = emoji
            else delete next.me
            upsertMessage({ ...m, reactions: next })
            const r = await reactToInboxMessage(m.id, emoji)
            if (!r.ok) { upsertMessage({ ...m, reactions: prev }); toast.error(r.error) }
        },
        onCopy: (m) => { if (m.body) navigator.clipboard.writeText(m.body).then(() => toast.success("Copied")) },
        onForward: (m) => setForwarding(m),
        onEdit: (m) => { setReplyTo(null); setEditing(m) },
        onDelete: (m) => setDeleting(m),
        onOpenImage: (url) => setLightbox(url),
        onStar: async (m) => {
            upsertMessage({ ...m, starred: !m.starred })
            const r = await starInboxMessage(m.id, !m.starred)
            if (!r.ok) { upsertMessage(m); toast.error(r.error) }
            else toast.success(m.starred ? "Unstarred" : "Starred")
        },
        onInfo: (m) => setInfoFor(m),
        onJumpTo: (waId) => { void jumpTo((x) => x.wa_message_id === waId) },
    }), [upsertMessage, jumpTo])

    if (!selectedId || !conversation) {
        return (
            <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted/30 p-8 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-card text-2xl shadow-sm">💬</div>
                <p className="text-sm font-medium">Pick a conversation</p>
                <p className="max-w-xs text-xs text-muted-foreground">Messages to your linked WhatsApp number land here, live.</p>
            </div>
        )
    }

    // drops only when older rows are added above the top, never for new messages at the bottom (the list keeps its place)
    const firstItemIndex = topIndex

    return (
        <div className="relative flex h-full flex-col"
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files") && !conversation.blocked) { e.preventDefault(); setDragging(true) } }}
            onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false) }}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f && !conversation.blocked) setDroppedFile(f) }}
        >
            <ChatHeader chatAi={chatAi} onSelect={() => setPicked(new Set())} conversation={conversation} onBack={() => select(null)} onSearch={() => setSearchOpen((v) => !v)} />

            {searchOpen && (
                <ChatSearch db={db} conversationId={conversation.id}
                    onQuery={setHighlight}
                    onClose={() => { setSearchOpen(false); setHighlight("") }}
                    onPick={(m) => { void jumpTo((x) => x.id === m.id, m.created_at) }} />
            )}

            <div className="wa-chat-bg relative min-h-0 flex-1" style={chatThemeStyle(chatTheme)}>
                {messages.length === 0 ? (
                    loading
                        ? <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
                        : (
                            <div className="flex h-full flex-col">
                                <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground">{queued.length ? "No messages yet." : "No messages yet. Say hello 👋"}</div>
                                <div className="pb-3"><QueuedBubbles rows={queued} /></div>
                            </div>
                        )
                ) : (
                    <Virtuoso
                        // one list per chat, mounted once its first page is there, so it always opens on the newest message
                        key={selectedId}
                        ref={virtuoso}
                        className="h-full"
                        data={messages}
                        firstItemIndex={firstItemIndex}
                        initialTopMostItemIndex={{ index: "LAST", align: "end" }}
                        followOutput={(bottom) => (bottom || pinned.current ? "auto" : false)}
                        totalListHeightChanged={() => { if (pinned.current) toBottom() }}
                        scrollerRef={(el) => {
                            const prev = scroller.current
                            if (prev === el) return
                            const unpin = () => { pinned.current = false }
                            if (prev) { prev.removeEventListener("wheel", unpin); prev.removeEventListener("touchmove", unpin); prev.removeEventListener("keydown", unpin) }
                            scroller.current = el instanceof HTMLElement ? el : null
                            scroller.current?.addEventListener("wheel", unpin, { passive: true })
                            scroller.current?.addEventListener("touchmove", unpin, { passive: true })
                            scroller.current?.addEventListener("keydown", unpin)
                        }}
                        atBottomStateChange={(b) => { setAtBottom(b); if (b) pinned.current = true }}
                        atBottomThreshold={120}
                        startReached={() => { if (!loading) void loadOlder(selectedId) }}
                        computeItemKey={(_, m) => m.id}
                        components={{ Header: () => (loading ? <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div> : <div className="h-2" />), Footer: () => <><QueuedBubbles rows={queued} /><div className="h-3" /></> }}
                        itemContent={(index, m) => {
                            const i = index - firstItemIndex
                            const prev = messages[i - 1]
                            const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
                            return (
                                <div className="px-3 sm:px-[6%]">
                                    {newDay && (
                                        <div className="my-3 flex justify-center">
                                            <span className="rounded-lg bg-white/95 px-3 py-1 text-[11px] font-medium text-muted-foreground shadow-sm dark:bg-[#182229] dark:text-[#8696a0]">{dayLabel(m.created_at)}</span>
                                        </div>
                                    )}
                                    {picked ? (
                                        <div role="checkbox" aria-checked={picked.has(m.id)} tabIndex={0}
                                            onClick={() => { if (m.id.startsWith("tmp-")) return; const next = new Set(picked); if (next.has(m.id)) next.delete(m.id); else next.add(m.id); setPicked(next) }}
                                            onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); (e.currentTarget as HTMLElement).click() } }}
                                            className={`-mx-3 flex cursor-pointer items-center gap-3 px-3 sm:-mx-[6%] sm:px-[6%] ${picked.has(m.id) ? "bg-[#25D366]/10" : "hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"}`}>
                                            <span className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-[4px] border-2 ${picked.has(m.id) ? "border-[#25D366] bg-[#25D366] text-white" : "border-muted-foreground/50 bg-card"}`}>
                                                {picked.has(m.id) && <Check className="h-3 w-3" strokeWidth={3} />}
                                            </span>
                                            <div className="pointer-events-none min-w-0 flex-1">
                                                <MessageBubble m={m} sender={m.sender_id ? senders[m.sender_id] : undefined} inGroup={conversation.is_group} grouped={!!prev && !newDay && prev.direction === m.direction && (!conversation.is_group || prev.sender_id === m.sender_id)} actions={actions} highlight={highlight || undefined} />
                                            </div>
                                        </div>
                                    ) : <MessageBubble m={m} sender={m.sender_id ? senders[m.sender_id] : undefined} inGroup={conversation.is_group} grouped={!!prev && !newDay && prev.direction === m.direction && (!conversation.is_group || prev.sender_id === m.sender_id)} actions={actions} highlight={highlight || undefined} flash={flashId === m.id} />}
                                </div>
                            )
                        }}
                    />
                )}
                {!atBottom && messages.length > 0 && (
                    <button type="button" aria-label="Scroll to the latest message"
                        onClick={() => { pinned.current = true; virtuoso.current?.scrollToIndex({ index: "LAST", align: "end", behavior: "smooth" }) }}
                        className="absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full bg-card text-muted-foreground shadow-md hover:text-foreground">
                        <ArrowDown className="h-5 w-5" />
                    </button>
                )}
                {dragging && (
                    <div className="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#25D366] bg-card/90 text-sm font-medium">
                        <Upload className="h-6 w-6 text-[#128C7E]" />Drop to send
                    </div>
                )}
            </div>

            {picked ? (
                <SelectionBar messages={messages.filter((m) => picked.has(m.id))} onCancel={() => setPicked(null)}
                    onForward={(ms) => { setForwarding(ms); setPicked(null) }} onDone={() => setPicked(null)} />
            ) : conversation.blocked ? (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                    <span className="inline-flex items-center gap-1.5"><Ban className="h-3.5 w-3.5" />You blocked this contact. Their messages are not delivered and you can&apos;t send.</span>
                    <UnblockButton conversation={conversation} />
                </div>
            ) : (
                <>
                <ChatAiNote chat={chatAi} />
                <Composer key={conversation.id} conversation={conversation}
                    replyTo={replyTo} onCancelReply={() => setReplyTo(null)}
                    editing={editing} onCancelEdit={() => setEditing(null)}
                    droppedFile={droppedFile} onDroppedFileTaken={() => setDroppedFile(null)}
                    onSent={() => { pinned.current = true; toBottom(); setTimeout(() => void chatAi.reload(), 4500) }} />
                </>
            )}

            <DeleteDialog m={deleting} onClose={() => setDeleting(null)} />
            <MessageInfoDialog m={infoFor} onClose={() => setInfoFor(null)} />
            <ForwardDialog m={forwarding} fromId={conversation.id} onClose={() => setForwarding(null)} />
            <Dialog open={!!lightbox} onOpenChange={(v) => !v && setLightbox(null)}>
                <DialogContent className="max-w-4xl border-0 bg-black/95 p-2 sm:p-4">
                    <DialogTitle className="sr-only">Photo</DialogTitle>
                    {lightbox && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={lightbox} alt="" className="mx-auto max-h-[80vh] w-auto rounded object-contain" />
                    )}
                    {lightbox && <a href={lightbox} target="_blank" rel="noopener noreferrer" className="mx-auto text-xs text-white/70 hover:text-white">Open original</a>}
                </DialogContent>
            </Dialog>
        </div>
    )
}

// ─── search inside a chat ────────────────────────────────────────────────────

function ChatSearch({ db, conversationId, onQuery, onClose, onPick }: {
    db: DbClient; conversationId: string; onQuery: (q: string) => void; onClose: () => void; onPick: (m: Message) => void
}) {
    const [q, setQ] = useState("")
    const [results, setResults] = useState<Message[] | null>(null)
    useEffect(() => {
        const term = q.trim()
        onQuery(term)
        // eslint-disable-next-line react-hooks/set-state-in-effect -- clears results when the search term gets too short
        if (term.length < 2) { setResults(null); return }
        const t = setTimeout(async () => {
            const { data } = await db.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId).is("deleted_at", null)
                .ilike("body", `%${term.replace(/[%_]/g, "\\$&")}%`).order("created_at", { ascending: false }).limit(50)
            setResults((data ?? []) as Message[])
        }, 250)
        return () => clearTimeout(t)
    }, [q, db, conversationId, onQuery])

    return (
        <div className="border-b border-border/60 bg-card">
            <div className="flex items-center gap-2 px-3 py-2">
                <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} autoFocus placeholder="Search this chat"
                    onKeyDown={(e) => { if (e.key === "Escape") onClose() }}
                    className="h-8 min-w-0 flex-1 bg-transparent text-sm outline-none" />
                {results && <span className="shrink-0 text-[11px] text-muted-foreground">{results.length === 50 ? "50+" : results.length} found</span>}
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose} aria-label="Close search"><X className="h-4 w-4" /></Button>
            </div>
            {results && results.length > 0 && (
                <ul className="max-h-56 overflow-y-auto border-t border-border/60">
                    {results.map((m) => (
                        <li key={m.id}>
                            <button type="button" onClick={() => onPick(m)} className="flex w-full items-baseline gap-3 px-4 py-2 text-left hover:bg-muted/60">
                                <span className="w-20 shrink-0 text-[11px] text-muted-foreground">{dayLabel(m.created_at)}<br />{timeLabel(m.created_at)}</span>
                                <span className="line-clamp-2 min-w-0 flex-1 text-xs"><span className="text-muted-foreground">{m.direction === "out" ? "You: " : ""}</span>{m.body}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    )
}

// ─── header + contact actions ────────────────────────────────────────────────

function ChatHeader({ conversation, onBack, onSearch, onSelect, chatAi }: { conversation: Conversation; onBack: () => void; onSearch: () => void; onSelect: () => void; chatAi: ReturnType<typeof useChatAi> }) {
    const lists = useInbox(useShallow(selectLists))
    const [themeOpen, setThemeOpen] = useState(false)
    const setInfoOpen = useInbox((s) => s.setInfoOpen)
    const infoOpen = useInbox((s) => s.infoOpen)
    const opts = useChatOptions(conversation)
    const muted = isMuted(conversation)

    const hint = profileNameHint(conversation)
    const shown = displayName(conversation)
    const phone = conversation.phone ? `+${conversation.phone}` : null
    const sub = conversation.is_group
        ? (conversation.participants_count ? `${conversation.participants_count} members · tap for group info` : "Tap for group info")
        : [shown !== phone ? phone : null, hint].filter(Boolean).join(" · ") || (phone ? "Tap for contact info" : "Number hidden by WhatsApp")

    return (
        <header className="wa-panel-header flex items-center gap-2 border-b border-border/60 bg-card px-3 py-2">
            <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={onBack} aria-label="Back to conversations">
                <ArrowLeft className="h-4 w-4" />
            </Button>
            <button type="button" onClick={() => setInfoOpen(!infoOpen)} className="flex min-w-0 flex-1 items-center gap-3 rounded-md text-left" title={conversation.is_group ? "Group info" : "Contact info"}>
                <ContactAvatar c={conversation} size={40} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate text-sm font-semibold leading-tight">
                        <span className="truncate">{shown}</span>
                        {conversation.is_business && <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#25D366]" aria-label="Business account" />}
                        {muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Muted" />}
                        {conversation.blocked && <span className="rounded bg-red-50 px-1.5 py-px text-[10px] font-medium text-red-600 dark:bg-red-950/50">blocked</span>}
                        {conversation.status === "closed" && <span className="rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">{sub}</span>
                </span>
            </button>

            {!conversation.is_group && <ChatAiPill chat={chatAi} />}
            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onSearch} aria-label="Search this chat" title="Search this chat">
                <Search className="h-4 w-4" />
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Chat options">
                        <MoreVertical className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setInfoOpen(true)}><Info className="h-4 w-4" />{conversation.is_group ? "Group info" : "Contact info"}</DropdownMenuItem>
                    <DropdownMenuItem onClick={onSearch}><Search className="h-4 w-4" />Search</DropdownMenuItem>
                    <DropdownMenuItem onClick={onSelect}><CheckSquare className="h-4 w-4" />Select messages</DropdownMenuItem>
                    {muted
                        ? <DropdownMenuItem onClick={() => opts.run("unmute")}><Bell className="h-4 w-4" />Unmute notifications</DropdownMenuItem>
                        : (
                            <DropdownMenuSub>
                                <DropdownMenuSubTrigger className="gap-2"><BellOff className="h-4 w-4" />Mute notifications</DropdownMenuSubTrigger>
                                <DropdownMenuSubContent>
                                    <DropdownMenuItem onClick={() => opts.run("mute", 8)}>8 hours</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => opts.run("mute", 168)}>1 week</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => opts.run("mute", 0)}>Always</DropdownMenuItem>
                                </DropdownMenuSubContent>
                            </DropdownMenuSub>
                        )}
                    <DropdownMenuItem onClick={() => setThemeOpen(true)}><Palette className="h-4 w-4" />Chat theme</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => opts.run(conversation.favorite ? "unfavorite" : "favorite")}>{conversation.favorite ? <><HeartOff className="h-4 w-4" />Remove from Favorites</> : <><Heart className="h-4 w-4" />Add to Favorites</>}</DropdownMenuItem>
                    <DropdownMenuSub>
                        <DropdownMenuSubTrigger className="gap-2"><ListPlus className="h-4 w-4" />Add to list</DropdownMenuSubTrigger>
                        <DropdownMenuSubContent className="w-52">
                            {lists.map((l) => (
                                <DropdownMenuItem key={l} onSelect={(e) => { e.preventDefault(); void opts.toggleList(l) }}>
                                    <span className={`flex h-4 w-4 items-center justify-center rounded-[3px] border ${conversation.labels.includes(l) ? "border-[#25D366] bg-[#25D366] text-white" : "border-muted-foreground/50"}`}>{conversation.labels.includes(l) && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                                    <span className="truncate">{l}</span>
                                </DropdownMenuItem>
                            ))}
                            {lists.length > 0 && <DropdownMenuSeparator />}
                            <DropdownMenuItem onClick={opts.askNewList}><Plus className="h-4 w-4" />New list</DropdownMenuItem>
                        </DropdownMenuSubContent>
                    </DropdownMenuSub>
                    {!conversation.is_group && <DropdownMenuItem onClick={opts.askRename}><Pencil className="h-4 w-4" />{conversation.custom_name ? "Change your name for them" : "Rename contact"}</DropdownMenuItem>}
                    <DropdownMenuItem onClick={() => opts.run(conversation.pinned ? "unpin" : "pin")}>{conversation.pinned ? <><PinOff className="h-4 w-4" />Unpin chat</> : <><Pin className="h-4 w-4" />Pin chat</>}</DropdownMenuItem>
                    <DropdownMenuItem onClick={opts.toggleStatus}>{conversation.status === "closed" ? <><CheckCircle2 className="h-4 w-4" />Reopen chat</> : <><XCircle className="h-4 w-4" />Close chat</>}</DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={opts.askClear}><MinusCircle className="h-4 w-4" />Clear chat</DropdownMenuItem>
                    {conversation.is_group
                        ? <DropdownMenuItem onClick={opts.askLeave} className="text-red-600 focus:text-red-600"><LogOut className="h-4 w-4" />Exit group</DropdownMenuItem>
                        : <>
                            {conversation.blocked
                                ? <DropdownMenuItem onClick={opts.unblock}><ShieldCheck className="h-4 w-4" />Unblock contact</DropdownMenuItem>
                                : <DropdownMenuItem onClick={opts.askBlock} className="text-red-600 focus:text-red-600"><Ban className="h-4 w-4" />Block contact</DropdownMenuItem>}
                            <DropdownMenuItem onClick={opts.askDelete} className="text-red-600 focus:text-red-600"><Trash2 className="h-4 w-4" />Delete chat</DropdownMenuItem>
                        </>}
                </DropdownMenuContent>
            </DropdownMenu>
            {opts.dialogs}
            {themeOpen && <ChatThemeDialog onClose={() => setThemeOpen(false)} />}
        </header>
    )
}

function UnblockButton({ conversation }: { conversation: Conversation }) {
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [busy, setBusy] = useState(false)
    return (
        <Button size="sm" variant="outline" disabled={busy} onClick={async () => {
            setBusy(true)
            const r = await setInboxBlocked(conversation.id, false)
            setBusy(false)
            if (!r.ok) { toast.error(r.error); return }
            upsertConversation(r.conversation); toast.success("Contact unblocked")
        }}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}Unblock
        </Button>
    )
}

// ─── chat theme and select messages ──────────────────────────────────────────

const CHAT_THEMES: { key: string; label: string; light: string; dark: string }[] = [
    { key: "default", label: "Default", light: "#efeae2", dark: "#0b141a" },
    { key: "mint", label: "Mint", light: "#d9fdd3", dark: "#0d2a22" },
    { key: "sky", label: "Sky", light: "#d6ecfa", dark: "#0c2233" },
    { key: "sand", label: "Sand", light: "#f6ecd6", dark: "#2a2216" },
    { key: "rose", label: "Rose", light: "#fbe3ea", dark: "#2c1820" },
    { key: "lavender", label: "Lavender", light: "#ebe4fb", dark: "#1f1a30" },
    { key: "slate", label: "Slate", light: "#e3e7eb", dark: "#161c22" },
    { key: "plain", label: "Plain", light: "#ffffff", dark: "#111b21" },
]

/** Inline background for the chosen theme; the default keeps the CSS doodle pattern. */
function chatThemeStyle(key: string): React.CSSProperties | undefined {
    const t = CHAT_THEMES.find((x) => x.key === key)
    if (!t || t.key === "default") return undefined
    return { ["--chat-bg" as string]: t.light, ["--chat-bg-dark" as string]: t.dark, backgroundColor: "var(--chat-bg)" }
}

function ChatThemeDialog({ onClose }: { onClose: () => void }) {
    const chatTheme = useInbox((s) => s.chatTheme)
    const setChatTheme = useInbox((s) => s.setChatTheme)
    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Chat theme</DialogTitle>
                    <DialogDescription>The background behind every chat, saved in this browser.</DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-4 gap-3">
                    {CHAT_THEMES.map((t) => (
                        <button key={t.key} type="button" onClick={() => setChatTheme(t.key)} className="flex flex-col items-center gap-1.5 text-xs">
                            <span className={`relative flex h-16 w-full items-end justify-end overflow-hidden rounded-lg border p-1.5 ${chatTheme === t.key ? "ring-2 ring-[#25D366] ring-offset-2 ring-offset-background" : ""}`}>
                                <span className="absolute inset-0 dark:hidden" style={{ background: t.light }} />
                                <span className="absolute inset-0 hidden dark:block" style={{ background: t.dark }} />
                                <span className="relative h-2.5 w-8 rounded bg-[#d9fdd3] shadow-sm dark:bg-[#005c4b]" />
                            </span>
                            {t.label}
                        </button>
                    ))}
                </div>
                <DialogFooter><Button onClick={onClose}>Done</Button></DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function SelectionBar({ messages, onCancel, onForward, onDone }: {
    messages: Message[]; onCancel: () => void; onForward: (ms: Message[]) => void; onDone: () => void
}) {
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const removeMessage = useInbox((s) => s.removeMessage)
    const [confirm, setConfirm] = useState(false)
    const [busy, setBusy] = useState(false)
    const live = messages.filter((m) => !m.deleted_at)
    const allStarred = live.length > 0 && live.every((m) => m.starred)
    const allMine = live.length > 0 && live.every((m) => m.direction === "out")
    const copy = () => {
        const text = live.map((m) => `[${dayLabel(m.created_at)} ${timeLabel(m.created_at)}] ${m.direction === "out" ? "You" : m.sender_name ?? "Them"}: ${m.body ?? previewOf(m)}`).join("\n")
        navigator.clipboard.writeText(text).then(() => { toast.success(`${live.length} message${live.length === 1 ? "" : "s"} copied`); onDone() })
    }
    const star = async () => {
        setBusy(true)
        for (const m of live) {
            const r = await starInboxMessage(m.id, !allStarred)
            if (r.ok && r.message) upsertMessage(r.message)
        }
        setBusy(false)
        toast.success(allStarred ? "Unstarred" : "Starred")
        onDone()
    }
    const remove = async (everyone: boolean) => {
        setBusy(true)
        let failed = 0
        for (const m of messages) {
            const r = await deleteInboxMessage(m.id, everyone)
            if (!r.ok) { failed++; continue }
            if (r.removed) removeMessage(m.conversation_id, r.removed)
            else if (r.message) upsertMessage(r.message)
        }
        setBusy(false)
        setConfirm(false)
        if (failed) toast.error(`${failed} could not be deleted`)
        else toast.success(`${messages.length} deleted`)
        onDone()
    }
    const n = messages.length
    return (
        <div className="flex items-center gap-2 border-t border-border/60 bg-[#f0f2f5] px-3 py-2.5 dark:bg-[#202c33]">
            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onCancel} aria-label="Cancel selection"><X className="h-5 w-5" /></Button>
            <span className="flex-1 text-sm">{n} selected</span>
            <Button variant="ghost" size="icon" className="h-9 w-9" disabled={!live.length || busy} onClick={copy} aria-label="Copy" title="Copy"><Copy className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" disabled={!live.length || busy} onClick={star} aria-label={allStarred ? "Unstar" : "Star"} title={allStarred ? "Unstar" : "Star"}>{allStarred ? <StarOff className="h-5 w-5" /> : <Star className="h-5 w-5" />}</Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" disabled={!n || busy} onClick={() => setConfirm(true)} aria-label="Delete" title="Delete"><Trash2 className="h-5 w-5" /></Button>
            <Button variant="ghost" size="icon" className="h-9 w-9" disabled={!live.length || busy} onClick={() => onForward(live)} aria-label="Forward" title="Forward"><Forward className="h-5 w-5" /></Button>
            <AlertDialog open={confirm} onOpenChange={(v) => !v && setConfirm(false)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete {n} message{n === 1 ? "" : "s"}?</AlertDialogTitle>
                        <AlertDialogDescription>{allMine ? "“Delete for everyone” removes them from their phone too. “Delete for me” only removes them here and on your phone." : "This removes them here and on your phone. Others keep their copy."}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2 sm:gap-0">
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <Button variant="outline" disabled={busy} onClick={() => remove(false)}>Delete for me</Button>
                        {allMine && <Button disabled={busy} className="bg-red-600 text-white hover:bg-red-700" onClick={() => remove(true)}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Delete for everyone</Button>}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}

// ─── message info, delete, forward ───────────────────────────────────────────

function MessageInfoDialog({ m, onClose }: { m: Message | null; onClose: () => void }) {
    const [info, setInfo] = useState<{ sent_at: string; delivered_at: string | null; read_at: string | null; played_at: string | null } | null>(null)
    const [error, setError] = useState<string | null>(null)
    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the previous message's info before loading the new one
        setInfo(null); setError(null)
        if (m) inboxMessageInfo(m.id).then((r) => (r.ok ? setInfo(r) : setError(r.error)))
    }, [m])
    if (!m) return null
    const when = (iso: string | null) => (iso ? `${dayLabel(iso)}, ${timeLabel(iso)}` : "Not yet")
    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>Message info</DialogTitle>
                    <DialogDescription className="line-clamp-3">{previewOf(m)}</DialogDescription>
                </DialogHeader>
                {error ? <p className="text-sm text-red-600">{error}</p> : !info ? <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" /> : (
                    <dl className="space-y-3 text-sm">
                        <InfoTime label="Sent" value={when(info.sent_at)} />
                        <InfoTime label="Delivered" value={when(info.delivered_at)} />
                        <InfoTime label={m.is_voice ? "Played" : "Read"} value={when(m.is_voice ? info.played_at ?? info.read_at : info.read_at)} blue={!!(info.read_at || info.played_at)} />
                    </dl>
                )}
            </DialogContent>
        </Dialog>
    )
}

function InfoTime({ label, value, blue }: { label: string; value: string; blue?: boolean }) {
    return (
        <div className="flex items-center justify-between gap-4">
            <dt className={`font-medium ${blue ? "text-sky-600 dark:text-sky-400" : ""}`}>{label}</dt>
            <dd className="text-muted-foreground">{value}</dd>
        </div>
    )
}


function DeleteDialog({ m, onClose }: { m: Message | null; onClose: () => void }) {
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const removeMessage = useInbox((s) => s.removeMessage)
    const [busy, setBusy] = useState<"me" | "everyone" | null>(null)
    if (!m) return null
    const run = async (everyone: boolean) => {
        setBusy(everyone ? "everyone" : "me")
        const r = await deleteInboxMessage(m.id, everyone)
        setBusy(null)
        if (!r.ok) { toast.error(r.error); return }
        if (r.message) upsertMessage(r.message)
        if (r.removed) removeMessage(m.conversation_id, r.removed)
        onClose()
    }
    const ownRecent = m.direction === "out"
    return (
        <AlertDialog open onOpenChange={(v) => !v && onClose()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Delete message?</AlertDialogTitle>
                    <AlertDialogDescription>
                        {ownRecent ? "“Delete for everyone” removes it from their phone too. “Delete for me” only removes it here and on your phone." : "This removes it here and on your phone. They keep their copy."}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="gap-2 sm:gap-0">
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <Button variant="outline" disabled={!!busy} onClick={() => run(false)}>{busy === "me" && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Delete for me</Button>
                    {ownRecent && (
                        <Button disabled={!!busy} onClick={() => run(true)} className="bg-red-600 text-white hover:bg-red-700">
                            {busy === "everyone" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />}Delete for everyone
                        </Button>
                    )}
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    )
}

function ForwardDialog({ m: one, fromId, onClose }: { m: Message | Message[] | null; fromId: string; onClose: () => void }) {
    const many = one ? (Array.isArray(one) ? one : [one]) : []
    const conversations = useInbox((s) => s.conversations)
    const [q, setQ] = useState("")
    const [busy, setBusy] = useState<string | null>(null)
    const list = useMemo(() => {
        const term = q.trim().toLowerCase()
        return selectVisible({ conversations, query: "", filter: "all" } as Parameters<typeof selectVisible>[0])
            .filter((c) => c.id !== fromId && !c.blocked)
            .filter((c) => !term || displayName(c).toLowerCase().includes(term) || (c.phone ?? "").includes(term.replace(/\D/g, "") || "~"))
            .slice(0, 60)
    }, [conversations, q, fromId])
    if (!many.length) return null
    const send = async (c: Conversation) => {
        setBusy(c.id)
        for (const x of many) {
            const r = await forwardInboxMessage(x.id, c.id)
            if (!r.ok) { setBusy(null); toast.error(r.error); return }
        }
        setBusy(null)
        toast.success(`${many.length > 1 ? `${many.length} messages forwarded` : "Forwarded"} to ${displayName(c)}`)
        onClose()
    }
    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>{many.length > 1 ? `Forward ${many.length} messages` : "Forward message"}</DialogTitle>
                    <DialogDescription className="line-clamp-2">{many.length > 1 ? "They are sent in order." : previewOf(many[0]!)}</DialogDescription>
                </DialogHeader>
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" autoFocus className="h-9 text-sm" />
                <ul className="-mx-2 max-h-80 overflow-y-auto">
                    {list.map((c) => (
                        <li key={c.id}>
                            <button type="button" disabled={!!busy} onClick={() => send(c)} className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-muted/60 disabled:opacity-60">
                                <ContactAvatar c={c} size={36} />
                                <span className="min-w-0 flex-1 truncate text-sm">{displayName(c)}</span>
                                {busy === c.id && <Loader2 className="h-4 w-4 animate-spin" />}
                            </button>
                        </li>
                    ))}
                    {list.length === 0 && <li className="p-4 text-center text-xs text-muted-foreground">No chats match</li>}
                </ul>
            </DialogContent>
        </Dialog>
    )
}

// ─── composer: text, emoji, attachment, voice note, reply and edit ───────────

// Keyed by chat where it is used: a voice note being recorded, or a draft, never carries over to another chat.
function Composer({ conversation, replyTo, onCancelReply, editing, onCancelEdit, droppedFile, onDroppedFileTaken, onSent }: {
    conversation: Conversation
    replyTo: Message | null; onCancelReply: () => void
    editing: Message | null; onCancelEdit: () => void
    droppedFile: File | null; onDroppedFileTaken: () => void
    onSent: () => void
}) {
    const conversationId = conversation.id
    const [text, setText] = useState("")
    const [file, setFile] = useState<File | null>(null)
    const [asSticker, setAsSticker] = useState(false)
    const [sending, setSending] = useState(false)
    const [emojiOpen, setEmojiOpen] = useState(false)
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const ref = useRef<HTMLTextAreaElement>(null)
    const lastTyping = useRef(0)
    const filePreview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file])
    useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview) }, [filePreview])

    const resize = () => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(128, el.scrollHeight)}px` }

    // eslint-disable-next-line react-hooks/set-state-in-effect -- clears the draft when another chat is opened
    useEffect(() => { setText(""); setFile(null); ref.current?.focus() }, [conversationId])
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the message being edited into the box
    useEffect(() => { if (editing) { setText(editing.body ?? ""); setFile(null); setTimeout(() => { ref.current?.focus(); resize() }, 0) } }, [editing])
    useEffect(() => { if (replyTo) ref.current?.focus() }, [replyTo])

    const pickFile = (f: File | null, opts?: { sticker?: boolean }) => {
        if (!f) return
        setAsSticker(!!opts?.sticker)
        const kind = mediaKindOfMime(f.type || "application/octet-stream")
        const limit = MEDIA_LIMITS[kind] ?? MEDIA_LIMITS.document!
        if (f.size > limit) { toast.error(`${kind === "sticker" ? "Sticker" : kind[0]!.toUpperCase() + kind.slice(1)} files can be at most ${formatBytes(limit)} on WhatsApp`); return }
        if (editing) onCancelEdit()
        setFile(f)
        ref.current?.focus()
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- takes a file dropped on the chat, then clears it in the parent
    useEffect(() => { if (droppedFile) { pickFile(droppedFile); onDroppedFileTaken() } })

    const insertEmoji = (e: string) => {
        const el = ref.current
        const start = el?.selectionStart ?? text.length
        const end = el?.selectionEnd ?? text.length
        const next = text.slice(0, start) + e + text.slice(end)
        setText(next)
        setTimeout(() => { el?.focus(); el?.setSelectionRange(start + e.length, start + e.length); resize() }, 0)
    }

    const typing = () => {
        const now = Date.now()
        if (now - lastTyping.current > 8000) { lastTyping.current = now; void sendInboxTyping(conversationId) }
    }

    const optimisticBase = (clientRef: string): Message => ({
        id: `tmp-${clientRef}`, conversation_id: conversationId, channel: conversation.channel, chat_id: conversation.chat_id,
        direction: "out", type: "text", body: null, media_url: null, media_mime: null, status: "pending", wa_message_id: null,
        client_ref: clientRef, sender_name: null, sender_id: null, error: null, media_name: null, media_size: null, is_voice: false,
        quoted_wa_id: replyTo?.wa_message_id ?? null, quoted_body: replyTo?.body ?? null, quoted_type: replyTo?.type ?? null,
        quoted_from_me: replyTo ? replyTo.direction === "out" : null, reactions: {}, edited_at: null, starred: false, deleted_at: null,
        created_at: new Date().toISOString(),
    })

    const sendFile = async (f: File, caption: string, voice = false, sticker = false) => {
        const clientRef = crypto.randomUUID()
        const kind = sticker ? "sticker" : mediaKindOfMime(f.type || "application/octet-stream")
        const optimistic: Message = {
            ...optimisticBase(clientRef), type: kind, body: voice ? null : caption || null,
            media_url: URL.createObjectURL(f), media_mime: f.type || null, media_name: voice ? null : f.name, media_size: f.size, is_voice: voice,
        }
        upsertMessage(optimistic)
        const reply = replyTo
        onCancelReply()
        onSent()
        const form = new FormData()
        form.append("file", f, f.name)
        form.append("conversation_id", conversationId)
        form.append("caption", voice ? "" : caption)
        form.append("client_ref", clientRef)
        if (voice) form.append("voice", "1")
        if (sticker) form.append("sticker", "1")
        if (reply) form.append("reply_to", reply.id)
        const r = await sendInboxMedia(form)
        if (!r.ok) upsertMessage({ ...optimistic, status: "failed", error: r.error })
        else {
            if (r.message) upsertMessage(r.message)
            // the bubble now shows the saved file: free the in-browser copy
            setTimeout(() => URL.revokeObjectURL(optimistic.media_url!), 30_000)
        }
    }

    const send = async () => {
        const body = text.trim()
        if ((!body && !file) || sending) return
        if (editing) {
            if (body === (editing.body ?? "").trim()) { onCancelEdit(); setText(""); return }
            setSending(true)
            const before = editing
            upsertMessage({ ...before, body, edited_at: new Date().toISOString() })
            setText(""); onCancelEdit()
            const r = await editInboxMessage(before.id, body)
            setSending(false)
            if (!r.ok) { upsertMessage(before); toast.error(r.error) }
            else if (r.message) upsertMessage(r.message)
            return
        }
        setSending(true)
        setText("")
        setTimeout(resize, 0)
        if (file) {
            const f = file
            setFile(null)
            await sendFile(f, asSticker ? "" : body, false, asSticker)
        } else {
            const clientRef = crypto.randomUUID()
            const optimistic: Message = { ...optimisticBase(clientRef), body }
            upsertMessage(optimistic)
            const reply = replyTo
            onCancelReply()
            onSent()
            const r = await sendInboxMessage(conversationId, body, clientRef, reply?.id)
            if (!r.ok) upsertMessage({ ...optimistic, status: "failed", error: r.error })
            else if (r.message) upsertMessage(r.message)
        }
        setSending(false)
        ref.current?.focus()
    }

    const canSend = (!!text.trim() || !!file) && !sending

    const compose = async (input: ComposeInput) => {
        const clientRef = crypto.randomUUID()
        const r = await sendInboxCompose(conversationId, input, clientRef)
        if (!r.ok) { toast.error(r.error); return false }
        if (r.message) upsertMessage(r.message)
        onSent()
        return true
    }

    return (
        <div className="border-t border-border/60 bg-[#f0f2f5] dark:bg-[#202c33]">
            {(replyTo || editing) && (
                <div className="flex items-center gap-2 px-3 pt-2">
                    <div className="flex min-w-0 flex-1 overflow-hidden rounded-md bg-card text-xs">
                        <span className={`w-1 shrink-0 ${editing || replyTo?.direction === "out" ? "bg-[#25D366]" : "bg-sky-500"}`} />
                        <div className="min-w-0 px-2.5 py-1.5">
                            <p className="font-semibold text-[#128C7E] dark:text-[#25D366]">{editing ? "Edit message" : replyTo?.direction === "out" ? "Replying to yourself" : "Replying"}</p>
                            <p className="truncate text-muted-foreground">{previewOf((editing ?? replyTo)!)}</p>
                        </div>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => { if (editing) { onCancelEdit(); setText("") } else onCancelReply() }} aria-label={editing ? "Cancel edit" : "Cancel reply"}>
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            )}
            {file && (
                <div className="mx-3 mt-2 flex items-center gap-3 rounded-md bg-card px-3 py-2">
                    {filePreview ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={filePreview} alt="" className="h-12 w-12 rounded-md object-cover" />
                    ) : (
                        <span className="flex h-12 w-12 items-center justify-center rounded-md bg-muted"><FileText className="h-5 w-5 text-muted-foreground" /></span>
                    )}
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{file.name}</p>
                        <p className="text-[11px] text-muted-foreground">{formatBytes(file.size)} · {asSticker ? "sends as a sticker" : `${mediaKindOfMime(file.type || "application/octet-stream")}${text.trim() ? "" : " · add a caption below (optional)"}`}</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setFile(null)} aria-label="Remove attachment"><X className="h-4 w-4" /></Button>
                </div>
            )}
            <VoiceRecorderOr
                onVoice={(f) => sendFile(f, "", true)}
                idle={!text.trim() && !file && !editing}
            >
                {(startRecording) => (
                    <div className="relative flex items-end gap-1 p-2">
                        {emojiOpen && <EmojiPicker onPick={insertEmoji} onClose={() => setEmojiOpen(false)} />}
                        <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-muted-foreground" onClick={() => setEmojiOpen((v) => !v)} aria-label="Emoji" title="Emoji">
                            <Smile className="h-5 w-5" />
                        </Button>
                        {!editing && <AttachMenu disabled={sending} isGroup={conversation.is_group} onFile={pickFile} onCompose={compose} />}
                        <textarea
                            ref={ref}
                            value={text}
                            onChange={(e) => { setText(e.target.value); typing() }}
                            onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send() }
                                if (e.key === "Escape") { if (editing) { onCancelEdit(); setText("") } else if (replyTo) onCancelReply() }
                            }}
                            onPaste={(e) => { const f = Array.from(e.clipboardData.files)[0]; if (f) { e.preventDefault(); pickFile(f) } }}
                            rows={1}
                            placeholder={file ? (asSticker ? "Press Enter to send the sticker" : "Caption (optional)") : "Type a message"}
                            className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border-0 bg-card px-3 py-2.5 text-sm outline-none ring-1 ring-transparent focus:ring-[#25D366]/60"
                            onInput={resize}
                        />
                        {!text.trim() && !file && !editing ? (
                            <Button onClick={startRecording} size="icon" className="h-10 w-10 shrink-0 rounded-full bg-[#128C7E] text-white hover:bg-[#0f7a6d]" aria-label="Record a voice note" title="Record a voice note">
                                <Mic className="h-5 w-5" />
                            </Button>
                        ) : (
                            <Button onClick={send} disabled={!canSend} size="icon" className="h-10 w-10 shrink-0 rounded-full bg-[#128C7E] text-white hover:bg-[#0f7a6d]" aria-label={editing ? "Save edit" : "Send"}>
                                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                            </Button>
                        )}
                    </div>
                )}
            </VoiceRecorderOr>
        </div>
    )
}

/** Shows the composer, or, while recording a voice note, the recording bar (timer, cancel, send). */
function VoiceRecorderOr({ children, onVoice }: { children: (start: () => void) => React.ReactNode; onVoice: (f: File) => void; idle: boolean }) {
    const [recording, setRecording] = useState(false)
    const [seconds, setSeconds] = useState(0)
    const rec = useRef<MediaRecorder | null>(null)
    const chunks = useRef<Blob[]>([])
    const keep = useRef(false)
    const timer = useRef<ReturnType<typeof setInterval> | null>(null)

    const stopAll = () => {
        if (timer.current) clearInterval(timer.current)
        rec.current?.stream.getTracks().forEach((t) => t.stop())
    }
    useEffect(() => () => { keep.current = false; if (rec.current?.state === "recording") rec.current.stop(); stopAll() }, [])

    const start = async () => {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { toast.error("This browser can't record audio"); return }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
            const mime = ["audio/ogg;codecs=opus", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t)) ?? ""
            const r = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
            chunks.current = []
            r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data) }
            r.onstop = () => {
                stopAll()
                setRecording(false)
                if (!keep.current || !chunks.current.length) return
                const type = (r.mimeType || "audio/webm").split(";")[0]!
                const blob = new Blob(chunks.current, { type })
                onVoice(new File([blob], `voice.${type.includes("ogg") ? "ogg" : "webm"}`, { type }))
            }
            rec.current = r
            r.start(250)
            setSeconds(0)
            setRecording(true)
            timer.current = setInterval(() => setSeconds((s) => {
                if (s + 1 >= 15 * 60) { keep.current = true; r.stop() }
                return s + 1
            }), 1000)
        } catch {
            toast.error("Microphone access was blocked. Allow it in the browser's address bar to record.")
        }
    }
    const finish = (send: boolean) => { keep.current = send; rec.current?.stop() }

    // eslint-disable-next-line react-hooks/refs -- children gets the start handler, refs are only read when it is clicked
    if (!recording) return <>{children(start)}</>
    return (
        <div className="flex items-center gap-3 p-2">
            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-red-600" onClick={() => finish(false)} aria-label="Discard recording" title="Discard">
                <Trash2 className="h-5 w-5" />
            </Button>
            <div className="flex flex-1 items-center gap-2 rounded-lg bg-card px-3 py-2.5 text-sm">
                <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-red-500" />
                <span className="tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
                <span className="text-xs text-muted-foreground">Recording voice note…</span>
            </div>
            <Button onClick={() => finish(true)} size="icon" className="h-10 w-10 shrink-0 rounded-full bg-[#128C7E] text-white hover:bg-[#0f7a6d]" aria-label="Send voice note">
                <SendHorizontal className="h-4 w-4" />
            </Button>
        </div>
    )
}
