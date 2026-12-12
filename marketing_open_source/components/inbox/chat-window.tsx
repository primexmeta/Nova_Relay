"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Virtuoso, type VirtuosoHandle } from "react-virtuoso"
import type { SupabaseClient } from "@supabase/supabase-js"
import { toast } from "sonner"
import { Archive, ArchiveRestore, ArrowLeft, Ban, Copy, FileText, Loader2, MoreVertical, Paperclip, Pencil, SendHorizontal, ShieldCheck, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { markInboxRead, sendInboxMedia, sendInboxMessage, setInboxBlocked, updateInboxConversation } from "@/app/inbox-actions"
import {
    MEDIA_LIMITS, MESSAGE_COLS, MESSAGE_PAGE, dayLabel, displayName, formatBytes, initialsOf, mediaKindOfMime, type Conversation, type Message,
} from "@/lib/inbox/types"
import { useInbox } from "./store"
import { MessageBubble } from "./message-bubble"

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
    const setLoading = useInbox((s) => s.setLoading)
    const clearUnread = useInbox((s) => s.clearUnread)
    const select = useInbox((s) => s.select)
    const virtuoso = useRef<VirtuosoHandle>(null)

    const loadPage = useCallback(async (conversationId: string, before?: string) => {
        setLoading(conversationId, true)
        let q = supabase.from("wa_messages").select(MESSAGE_COLS).eq("conversation_id", conversationId).order("created_at", { ascending: false }).limit(MESSAGE_PAGE)
        if (before) q = q.lt("created_at", before)
        const { data } = await q
        const rows = ((data ?? []) as Message[]).reverse()
        prependMessages(conversationId, rows, rows.length === MESSAGE_PAGE)
        setLoading(conversationId, false)
    }, [supabase, prependMessages, setLoading])

    // open a chat: first page (once) + mark as read
    useEffect(() => {
        if (!selectedId) return
        if (hasMore === undefined) loadPage(selectedId)
        if (conversation && conversation.unread_count > 0) {
            clearUnread(selectedId)
            markInboxRead(selectedId)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId])

    // live updates for the open chat only
    useEffect(() => {
        if (!selectedId) return
        const channel = supabase
            .channel(`wa-messages-${selectedId}`)
            .on("postgres_changes", { event: "*", schema: "public", table: "wa_messages", filter: `conversation_id=eq.${selectedId}` }, (payload) => {
                if (payload.eventType === "DELETE") return
                const row = payload.new as Message
                upsertMessage(row)
                if (row.direction === "in" && document.visibilityState === "visible") {
                    clearUnread(selectedId)
                    markInboxRead(selectedId)
                }
            })
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }, [supabase, selectedId, upsertMessage, clearUnread])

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
        <div className="flex h-full flex-col">
            <ChatHeader conversation={conversation} onBack={() => select(null)} />

            <div className="relative min-h-0 flex-1 bg-[#efeae2]/70">
                {messages.length === 0 && !loading ? (
                    <div className="flex h-full items-center justify-center p-6 text-center text-xs text-muted-foreground">No messages yet. Say hello 👋</div>
                ) : (
                    <Virtuoso
                        ref={virtuoso}
                        className="h-full"
                        data={messages}
                        firstItemIndex={firstItemIndex}
                        initialTopMostItemIndex={Math.max(0, messages.length - 1)}
                        followOutput={(atBottom) => (atBottom ? "smooth" : false)}
                        startReached={() => { if (hasMore && !loading && messages[0]) loadPage(selectedId, messages[0].created_at) }}
                        computeItemKey={(_, m) => m.id}
                        components={{ Header: () => (loading ? <div className="flex justify-center py-2"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div> : <div className="h-2" />), Footer: () => <div className="h-2" /> }}
                        itemContent={(index, m) => {
                            const i = index - firstItemIndex
                            const prev = messages[i - 1]
                            const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString()
                            return (
                                <div className="px-3 sm:px-6">
                                    {newDay && (
                                        <div className="my-2 flex justify-center">
                                            <span className="rounded-md bg-white/90 px-2 py-0.5 text-[11px] text-muted-foreground shadow-sm">{dayLabel(m.created_at)}</span>
                                        </div>
                                    )}
                                    <MessageBubble m={m} grouped={!!prev && !newDay && prev.direction === m.direction} />
                                </div>
                            )
                        }}
                    />
                )}
            </div>

            {conversation.blocked ? (
                <div className="flex items-center justify-between gap-3 border-t border-border/60 bg-red-50 px-4 py-3 text-xs text-red-700">
                    <span className="inline-flex items-center gap-1.5"><Ban className="h-3.5 w-3.5" />You blocked this contact. Their messages are not delivered and you can&apos;t send.</span>
                    <UnblockButton conversation={conversation} />
                </div>
            ) : (
                <Composer conversation={conversation} onSent={() => virtuoso.current?.scrollToIndex({ index: "LAST", behavior: "smooth" })} />
            )}
        </div>
    )
}

// ─── header + contact actions ────────────────────────────────────────────────

function ChatHeader({ conversation, onBack }: { conversation: Conversation; onBack: () => void }) {
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [rename, setRename] = useState(false)
    const [confirmBlock, setConfirmBlock] = useState(false)
    const [name, setName] = useState(conversation.name ?? "")
    const [busy, setBusy] = useState(false)

    useEffect(() => { setName(conversation.name ?? "") }, [conversation.id, conversation.name])

    const saveName = async () => {
        setBusy(true)
        const r = await updateInboxConversation(conversation.id, { name: name.trim() })
        setBusy(false)
        if (!r.ok) { toast.error(r.error); return }
        upsertConversation(r.conversation)
        setRename(false)
        toast.success(name.trim() ? "Name saved" : "Name cleared")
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

    return (
        <header className="flex items-center gap-3 border-b border-border/60 px-3 py-2.5">
            <Button variant="ghost" size="icon" className="h-8 w-8 md:hidden" onClick={onBack} aria-label="Back to conversations">
                <ArrowLeft className="h-4 w-4" />
            </Button>
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold bg-emerald-100 text-emerald-800`}>
                {initialsOf(conversation)}
            </span>
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold leading-tight">
                    {displayName(conversation)}
                    {conversation.blocked && <span className="ml-2 rounded bg-red-50 px-1.5 py-px text-[10px] font-medium text-red-600">blocked</span>}
                    {conversation.status === "closed" && <span className="ml-2 rounded bg-muted px-1.5 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                </p>
                <p className="truncate text-[11px] text-muted-foreground">{conversation.phone ? `+${conversation.phone}` : "Number hidden by WhatsApp"} · WhatsApp</p>
            </div>

            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Contact actions">
                        <MoreVertical className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => setRename(true)}><Pencil className="h-4 w-4" />Rename contact</DropdownMenuItem>
                    {conversation.phone && <DropdownMenuItem onClick={() => navigator.clipboard.writeText(`+${conversation.phone}`).then(() => toast.success("Number copied"))}><Copy className="h-4 w-4" />Copy number</DropdownMenuItem>}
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
                        <DialogDescription>Only you see this name.{conversation.phone ? ` The number stays +${conversation.phone}.` : ""}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-1">
                        <Label className="text-xs">Name</Label>
                        <Input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveName() }} maxLength={120} autoFocus className="h-9 text-sm" />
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

// ─── composer (text + attachment) ────────────────────────────────────────────

function Composer({ conversation, onSent }: { conversation: Conversation; onSent: () => void }) {
    const conversationId = conversation.id
    const [text, setText] = useState("")
    const [file, setFile] = useState<File | null>(null)
    const [sending, setSending] = useState(false)
    const upsertMessage = useInbox((s) => s.upsertMessage)
    const ref = useRef<HTMLTextAreaElement>(null)
    const fileRef = useRef<HTMLInputElement>(null)

    useEffect(() => { setText(""); setFile(null); ref.current?.focus() }, [conversationId])

    const pickFile = (f: File | null) => {
        if (!f) return
        const kind = mediaKindOfMime(f.type || "application/octet-stream")
        const limit = MEDIA_LIMITS[kind] ?? MEDIA_LIMITS.document!
        if (f.size > limit) { toast.error(`${kind === "sticker" ? "Sticker" : kind[0]!.toUpperCase() + kind.slice(1)} files can be at most ${formatBytes(limit)} on WhatsApp`); return }
        setFile(f)
        ref.current?.focus()
    }

    const send = async () => {
        const body = text.trim()
        if ((!body && !file) || sending) return
        const clientRef = crypto.randomUUID()
        const kind = file ? mediaKindOfMime(file.type || "application/octet-stream") : "text"
        const optimistic: Message = {
            id: `tmp-${clientRef}`, conversation_id: conversationId, channel: conversation.channel, chat_id: conversation.chat_id,
            direction: "out", type: kind === "text" ? "text" : kind, body: body || null,
            media_url: file ? URL.createObjectURL(file) : null, media_mime: file?.type ?? null, status: "pending", wa_message_id: null,
            client_ref: clientRef, sender_name: null, error: null, created_at: new Date().toISOString(),
        }
        upsertMessage(optimistic)
        setText(""); setFile(null)
        setSending(true)
        onSent()
        let r
        if (file) {
            const form = new FormData()
            form.append("file", file, file.name)
            form.append("conversation_id", conversationId)
            form.append("caption", body)
            form.append("client_ref", clientRef)
            r = await sendInboxMedia(form)
        } else {
            r = await sendInboxMessage(conversationId, body, clientRef)
        }
        setSending(false)
        if (!r.ok) upsertMessage({ ...optimistic, status: "failed", error: r.error })
        else if (r.message) upsertMessage(r.message)
        ref.current?.focus()
    }

    const canSend = (!!text.trim() || !!file) && !sending

    return (
        <div className="border-t border-border/60 bg-card">
            {file && (
                <div className="flex items-center gap-3 border-b border-border/60 px-3 py-2">
                    {file.type.startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={URL.createObjectURL(file)} alt="" className="h-12 w-12 rounded-md object-cover" />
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
            <div className="flex items-end gap-2 p-2.5">
                <input ref={fileRef} type="file" className="hidden" accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                    onChange={(e) => { pickFile(e.target.files?.[0] ?? null); e.target.value = "" }} />
                <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0 text-muted-foreground" onClick={() => fileRef.current?.click()} disabled={sending} aria-label="Attach a file" title="Photo, video, audio or document">
                    <Paperclip className="h-5 w-5" />
                </Button>
                <textarea
                    ref={ref}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send() } }}
                    onPaste={(e) => { const f = Array.from(e.clipboardData.files)[0]; if (f) { e.preventDefault(); pickFile(f) } }}
                    rows={1}
                    placeholder={file ? "Caption (optional)" : "Type a message"}
                    className="max-h-32 min-h-[40px] flex-1 resize-none rounded-lg border border-border/60 bg-muted/40 px-3 py-2.5 text-sm outline-none focus:border-teal-400 focus:bg-card"
                    style={{ height: "auto" }}
                    onInput={(e) => { const el = e.currentTarget; el.style.height = "auto"; el.style.height = `${Math.min(128, el.scrollHeight)}px` }}
                />
                <Button onClick={send} disabled={!canSend} size="icon" className="h-10 w-10 shrink-0 rounded-full bg-[#128C7E] hover:bg-[#0f7a6d]" aria-label="Send">
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
                </Button>
            </div>
        </div>
    )
}
