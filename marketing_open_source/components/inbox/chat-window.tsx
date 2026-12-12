"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso"
import type { SupabaseClient } from "@supabase/supabase-js"
import { toast } from "sonner"
import {
    Archive, ArchiveRestore, ArrowDown, ArrowLeft, Ban, Copy, FileText, Loader2, Mic, MoreVertical, Paperclip, Pencil, RefreshCw, Search,
    SendHorizontal, ShieldCheck, Smile, Trash2, Upload, X,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
    deleteInboxMessage, editInboxMessage, forwardInboxMessage, markInboxRead, reactToInboxMessage, refreshInboxContact, sendInboxMedia,
    sendInboxMessage, sendInboxTyping, setInboxBlocked, updateInboxConversation,
} from "@/app/inbox-actions"
import {
    MEDIA_LIMITS, MESSAGE_COLS, MESSAGE_PAGE, dayLabel, displayName, formatBytes, mediaKindOfMime, previewOf, profileNameHint, timeLabel,
    type Conversation, type Message,
} from "@/lib/inbox/types"
import { selectVisible, useInbox } from "./store"
import { MessageBubble, type BubbleActions } from "./message-bubble"
import { ContactAvatar } from "./contact-avatar"
import { EmojiPicker } from "./emoji-picker"

// Virtuoso needs a stable, large "first index" so older pages can be prepended.
const START_INDEX = 1_000_000
const EMPTY: Message[] = []

export function ChatWindow({ supabase }: { supabase: SupabaseClient }) {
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
    const [forwarding, setForwarding] = useState<Message | null>(null)
    const [lightbox, setLightbox] = useState<string | null>(null)
    const [searchOpen, setSearchOpen] = useState(false)
    const [highlight, setHighlight] = useState("")
    const [flashId, setFlashId] = useState<string | null>(null)
    const [atBottom, setAtBottom] = useState(true)
    const [dragging, setDragging] = useState(false)
    const [droppedFile, setDroppedFile] = useState<File | null>(null)

    const loadPage = useCallback(async (conversationId: string, before?: string) => {
        setLoading(conversationId, true)
        let q = supabase.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(MESSAGE_PAGE)
        if (before) q = q.lt("created_at", before)
        const { data } = await q
        const rows = ((data ?? []) as Message[]).reverse()
        prependMessages(conversationId, rows, rows.length === MESSAGE_PAGE)
        setLoading(conversationId, false)
        return rows
    }, [supabase, prependMessages, setLoading])

    // open a chat: first page (once), mark as read, and fetch the contact's latest name and photo
    useEffect(() => {
        if (!selectedId) return
        setReplyTo(null); setEditing(null); setSearchOpen(false); setHighlight("")
        if (hasMore === undefined) loadPage(selectedId)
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
        const channel = supabase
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
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }, [supabase, selectedId, upsertMessage, removeMessage, clearUnread])

    /** Scrolls to a message, loading older pages until it is in the list. */
    const jumpTo = useCallback(async (find: (m: Message) => boolean, olderThan?: string) => {
        if (!selectedId) return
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

    const firstItemIndex = START_INDEX - messages.length

    return (
        <div className="relative flex h-full flex-col"
            onDragOver={(e) => { if (e.dataTransfer.types.includes("Files") && !conversation.blocked) { e.preventDefault(); setDragging(true) } }}
            onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false) }}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f && !conversation.blocked) setDroppedFile(f) }}
        >
            <ChatHeader conversation={conversation} onBack={() => select(null)} onSearch={() => setSearchOpen((v) => !v)} />

            {searchOpen && (
                <ChatSearch supabase={supabase} conversationId={conversation.id}
                    onQuery={setHighlight}
                    onClose={() => { setSearchOpen(false); setHighlight("") }}
                    onPick={(m) => { void jumpTo((x) => x.id === m.id, m.created_at) }} />
            )}

            <div className="wa-chat-bg relative min-h-0 flex-1">
                {messages.length === 0 && !loading ? (
                    <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">No messages yet. Say hello 👋</div>
                ) : (
                    <Virtuoso
                        ref={virtuoso}
                        className="h-full"
                        data={messages}
                        firstItemIndex={firstItemIndex}
                        initialTopMostItemIndex={Math.max(0, messages.length - 1)}
                        followOutput={(bottom) => (bottom ? "smooth" : false)}
                        atBottomStateChange={setAtBottom}
                        atBottomThreshold={120}
                        startReached={() => { if (hasMore && !loading && messages[0]) loadPage(selectedId, messages[0].created_at) }}
                        computeItemKey={(_, m) => m.id}
                        components={{ Header: () => (loading ? <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div> : <div className="h-2" />), Footer: () => <div className="h-3" /> }}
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
                                    <MessageBubble m={m} grouped={!!prev && !newDay && prev.direction === m.direction} actions={actions} highlight={highlight || undefined} flash={flashId === m.id} />
                                </div>
                            )
                        }}
                    />
                )}
                {!atBottom && messages.length > 0 && (
                    <button type="button" aria-label="Scroll to the latest message"
                        onClick={() => virtuoso.current?.scrollToIndex({ index: "LAST", behavior: "smooth" })}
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

            {conversation.blocked ? (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/40 dark:text-red-300">
                    <span className="inline-flex items-center gap-1.5"><Ban className="h-3.5 w-3.5" />You blocked this contact. Their messages are not delivered and you can&apos;t send.</span>
                    <UnblockButton conversation={conversation} />
                </div>
            ) : (
                <Composer conversation={conversation}
                    replyTo={replyTo} onCancelReply={() => setReplyTo(null)}
                    editing={editing} onCancelEdit={() => setEditing(null)}
                    droppedFile={droppedFile} onDroppedFileTaken={() => setDroppedFile(null)}
                    onSent={() => virtuoso.current?.scrollToIndex({ index: "LAST", behavior: "smooth" })} />
            )}

            <DeleteDialog m={deleting} onClose={() => setDeleting(null)} />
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

function ChatSearch({ supabase, conversationId, onQuery, onClose, onPick }: {
    supabase: SupabaseClient; conversationId: string; onQuery: (q: string) => void; onClose: () => void; onPick: (m: Message) => void
}) {
    const [q, setQ] = useState("")
    const [results, setResults] = useState<Message[] | null>(null)
    useEffect(() => {
        const term = q.trim()
        onQuery(term)
        if (term.length < 2) { setResults(null); return }
        const t = setTimeout(async () => {
            const { data } = await supabase.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId).is("deleted_at", null)
                .ilike("body", `%${term.replace(/[%_]/g, "\\$&")}%`).order("created_at", { ascending: false }).limit(50)
            setResults((data ?? []) as Message[])
        }, 250)
        return () => clearTimeout(t)
    }, [q, supabase, conversationId, onQuery])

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

function ChatHeader({ conversation, onBack, onSearch }: { conversation: Conversation; onBack: () => void; onSearch: () => void }) {
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [rename, setRename] = useState(false)
    const [confirmBlock, setConfirmBlock] = useState(false)
    const [name, setName] = useState(conversation.custom_name ?? "")
    const [busy, setBusy] = useState(false)
    const [refreshing, setRefreshing] = useState(false)

    useEffect(() => { setName(conversation.custom_name ?? "") }, [conversation.id, conversation.custom_name])

    const saveName = async () => {
        setBusy(true)
        const r = await updateInboxConversation(conversation.id, { name: name.trim() })
        setBusy(false)
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        setRename(false)
        toast.success(name.trim() ? "Name saved" : "Your name removed; WhatsApp's name shows again")
    }

    const toggleStatus = async () => {
        const status = conversation.status === "closed" ? "open" : "closed"
        const r = await updateInboxConversation(conversation.id, { status })
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        toast.success(status === "closed" ? "Chat closed" : "Chat reopened")
    }

    const block = async () => {
        setBusy(true)
        const r = await setInboxBlocked(conversation.id, true)
        setBusy(false)
        setConfirmBlock(false)
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        toast.success(`${displayName(conversation)} blocked`)
    }

    const hint = profileNameHint(conversation)
    const shown = displayName(conversation)
    const phone = conversation.phone ? `+${conversation.phone}` : null
    const sub = [shown !== phone ? phone : null, hint].filter(Boolean).join(" · ") || (phone ? "WhatsApp" : "Number hidden by WhatsApp")

    return (
        <header className="flex items-center gap-3 border-b border-border/60 bg-card px-3 py-2">
            <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={onBack} aria-label="Back to conversations">
                <ArrowLeft className="h-4 w-4" />
            </Button>
            <ContactAvatar c={conversation} size={40} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight">
                    {shown}
                    {conversation.blocked && <span className="ml-2 rounded bg-red-50 px-1.5 py-px text-[10px] font-medium text-red-600 dark:bg-red-950/50">blocked</span>}
                    {conversation.status === "closed" && <span className="ml-2 rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{sub}</p>
            </div>

            <Button variant="ghost" size="icon" className="h-9 w-9" onClick={onSearch} aria-label="Search this chat" title="Search this chat">
                <Search className="h-4 w-4" />
            </Button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Contact actions">
                        <MoreVertical className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setRename(true)}><Pencil className="h-4 w-4" />{conversation.custom_name ? "Change your name for them" : "Rename contact"}</DropdownMenuItem>
                    {conversation.phone && <DropdownMenuItem onClick={() => navigator.clipboard.writeText(`+${conversation.phone}`).then(() => toast.success("Number copied"))}><Copy className="h-4 w-4" />Copy number</DropdownMenuItem>}
                    <DropdownMenuItem disabled={refreshing} onClick={async () => {
                        setRefreshing(true)
                        const r = await updateAndRefresh(conversation.id)
                        setRefreshing(false)
                        if (r) { upsertConversation(r); toast.success("Name and photo updated from WhatsApp") } else toast.error("Could not reach WhatsApp")
                    }}><RefreshCw className="h-4 w-4" />Refresh name and photo</DropdownMenuItem>
                    <DropdownMenuItem onClick={toggleStatus}>
                        {conversation.status === "closed" ? <><ArchiveRestore className="h-4 w-4" />Reopen chat</> : <><Archive className="h-4 w-4" />Close chat</>}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    {conversation.blocked ? (
                        <DropdownMenuItem onClick={async () => {
                            const r = await setInboxBlocked(conversation.id, false)
                            if (!r.ok) { toast.error(r.error); return }
                            upsertConversation(r.conversation); toast.success("Contact unblocked")
                        }}><ShieldCheck className="h-4 w-4" />Unblock contact</DropdownMenuItem>
                    ) : (
                        <DropdownMenuItem onClick={() => setConfirmBlock(true)} className="text-red-600 focus:text-red-600"><Ban className="h-4 w-4" />Block contact</DropdownMenuItem>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            <Dialog open={rename} onOpenChange={setRename}>
                <DialogContent className="sm:max-w-sm">
                    <DialogHeader>
                        <DialogTitle>Rename contact</DialogTitle>
                        <DialogDescription>
                            Only you see this name, and WhatsApp never overwrites it. Leave it empty to show {conversation.name ? `“${conversation.name}” from your phone` : conversation.push_name ? `their WhatsApp name “${conversation.push_name}”` : "their number"} again.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1">
                        <Label className="text-xs">Name</Label>
                        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveName() }} maxLength={120} autoFocus className="h-9 text-sm" placeholder={conversation.name ?? conversation.push_name ?? ""} />
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setRename(false)}>Cancel</Button>
                        <Button onClick={saveName} disabled={busy}>{busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Save</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <AlertDialog open={confirmBlock} onOpenChange={setConfirmBlock}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Block {displayName(conversation)}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            They won&apos;t be able to message your WhatsApp number and you can&apos;t send to them until you unblock. This is done on WhatsApp itself, not only in this inbox.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={(e) => { e.preventDefault(); block() }} disabled={busy} className="bg-red-600 hover:bg-red-700">
                            {busy && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Block
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </header>
    )
}

/** Fresh look-up now (opening a chat only re-checks when the last check is over 10 minutes old). */
async function updateAndRefresh(conversationId: string): Promise<Conversation | null> {
    const r = await refreshInboxContact(conversationId, true)
    return r.ok ? r.conversation : null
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

// ─── delete + forward ────────────────────────────────────────────────────────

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

function ForwardDialog({ m, fromId, onClose }: { m: Message | null; fromId: string; onClose: () => void }) {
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
    if (!m) return null
    const send = async (c: Conversation) => {
        setBusy(c.id)
        const r = await forwardInboxMessage(m.id, c.id)
        setBusy(null)
        if (!r.ok) { toast.error(r.error); return }
        toast.success(`Forwarded to ${displayName(c)}`)
        onClose()
    }
    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>Forward message</DialogTitle>
                    <DialogDescription className="line-clamp-2">{previewOf(m)}</DialogDescription>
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
    const [sending, setSending] = useState(false)
    const [emojiOpen, setEmojiOpen] = useState(false)
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const ref = useRef<HTMLTextAreaElement>(null)
    const fileRef = useRef<HTMLInputElement>(null)
    const lastTyping = useRef(0)
    const filePreview = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file])
    useEffect(() => () => { if (filePreview) URL.revokeObjectURL(filePreview) }, [filePreview])

    const resize = () => { const el = ref.current; if (!el) return; el.style.height = "auto"; el.style.height = `${Math.min(128, el.scrollHeight)}px` }

    useEffect(() => { setText(""); setFile(null); ref.current?.focus() }, [conversationId])
    useEffect(() => { if (editing) { setText(editing.body ?? ""); setFile(null); setTimeout(() => { ref.current?.focus(); resize() }, 0) } }, [editing])
    useEffect(() => { if (replyTo) ref.current?.focus() }, [replyTo])
    useEffect(() => { if (droppedFile) { pickFile(droppedFile); onDroppedFileTaken() } }) // eslint-disable-line react-hooks/exhaustive-deps

    const pickFile = (f: File | null) => {
        if (!f) return
        const kind = mediaKindOfMime(f.type || "application/octet-stream")
        const limit = MEDIA_LIMITS[kind] ?? MEDIA_LIMITS.document!
        if (f.size > limit) { toast.error(`${kind === "sticker" ? "Sticker" : kind[0]!.toUpperCase() + kind.slice(1)} files can be at most ${formatBytes(limit)} on WhatsApp`); return }
        if (editing) onCancelEdit()
        setFile(f)
        ref.current?.focus()
    }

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
        client_ref: clientRef, sender_name: null, error: null, media_name: null, media_size: null, is_voice: false,
        quoted_wa_id: replyTo?.wa_message_id ?? null, quoted_body: replyTo?.body ?? null, quoted_type: replyTo?.type ?? null,
        quoted_from_me: replyTo ? replyTo.direction === "out" : null, reactions: {}, edited_at: null, deleted_at: null,
        created_at: new Date().toISOString(),
    })

    const sendFile = async (f: File, caption: string, voice = false) => {
        const clientRef = crypto.randomUUID()
        const kind = mediaKindOfMime(f.type || "application/octet-stream")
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
        if (reply) form.append("reply_to", reply.id)
        const r = await sendInboxMedia(form)
        if (!r.ok) upsertMessage({ ...optimistic, status: "failed", error: r.error })
        else if (r.message) upsertMessage(r.message)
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
            await sendFile(f, body)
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
                        <p className="text-[11px] text-muted-foreground">{formatBytes(file.size)} · {mediaKindOfMime(file.type || "application/octet-stream")}{text.trim() ? "" : " · add a caption below (optional)"}</p>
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
                        <input ref={fileRef} type="file" className="hidden" accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                            onChange={(e) => { pickFile(e.target.files?.[0] ?? null); e.target.value = "" }} />
                        {!editing && (
                            <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-muted-foreground" onClick={() => fileRef.current?.click()} disabled={sending} aria-label="Attach a file" title="Photo, video, audio or document">
                                <Paperclip className="h-5 w-5" />
                            </Button>
                        )}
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
                            placeholder={file ? "Caption (optional)" : "Type a message"}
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
    useEffect(() => () => { keep.current = false; rec.current?.state === "recording" && rec.current.stop(); stopAll() }, [])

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
