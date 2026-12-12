"use client"

import { useState, useTransition } from "react"
import { useShallow } from "zustand/react/shallow"
import { Virtuoso } from "react-virtuoso"
import { toast } from "sonner"
import { Archive, ArchiveRestore, BellOff, ChevronDown, Bell, Loader2, MessageCircle, MessageSquarePlus, Pin, PinOff, RefreshCw, Search, Trash2 } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useChatOptions } from "./chat-options"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { startInboxConversation, syncInboxChats } from "@/app/inbox-actions"
import { displayName, isMuted, whenLabel, type Channel, type Conversation } from "@/lib/inbox/types"
import { selectVisible, useInbox } from "./store"
import { ContactAvatar } from "./contact-avatar"

const FILTERS: Array<{ key: "all" | "unread" | "archived"; label: string }> = [
    { key: "all", label: "All" }, { key: "unread", label: "Unread" }, { key: "archived", label: "Archived" },
]

export function ConversationList({ webReady }: { webReady: boolean }) {
    const visible = useInbox(useShallow(selectVisible))
    const archivedCount = useInbox((s) => Object.values(s.conversations).filter((c) => c.archived).length)
    const selectedId = useInbox((s) => s.selectedId)
    const select = useInbox((s) => s.select)
    const filter = useInbox((s) => s.filter)
    const setFilter = useInbox((s) => s.setFilter)
    const query = useInbox((s) => s.query)
    const setQuery = useInbox((s) => s.setQuery)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [newOpen, setNewOpen] = useState(false)
    const [syncing, startSync] = useTransition()

    const sync = () => startSync(async () => {
        const r = await syncInboxChats()
        if (!r.ok) toast.error(r.error)
        else toast.success(`${r.synced} chats synced from the phone`)
    })

    return (
        <div className="flex h-full flex-col">
            <div className="space-y-2.5 border-b border-border/60 p-3">
                <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-semibold">Inbox</h2>
                    <div className="flex gap-1">
                        {webReady && (
                            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={sync} disabled={syncing} title="Sync chats from the phone (WhatsApp Web)">
                                {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                            </Button>
                        )}
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setNewOpen(true)} title="New chat">
                            <MessageSquarePlus className="h-4 w-4" />
                        </Button>
                    </div>
                </div>
                <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, number or message" className="h-9 pl-8 text-sm" />
                </div>
                <div className="flex gap-1.5 overflow-x-auto">
                    {FILTERS.map((f) => (
                        <button key={f.key} type="button" onClick={() => setFilter(f.key)}
                            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${filter === f.key ? "border-foreground bg-foreground text-background" : "border-border/60 text-muted-foreground hover:text-foreground"}`}>
                            {f.label}{f.key === "archived" && archivedCount ? ` ${archivedCount}` : ""}
                        </button>
                    ))}
                </div>
            </div>

            {visible.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
                    <p className="text-sm font-medium">{filter === "archived" && !query ? "No archived chats" : `No conversations${query ? " match" : " yet"}`}</p>
                    <p className="text-xs text-muted-foreground">{query ? "Try another name or number." : "They appear here as soon as someone messages your number, or start one with the + button."}</p>
                </div>
            ) : (
                <Virtuoso
                    className="flex-1"
                    data={visible}
                    computeItemKey={(_, c) => c.id}
                    itemContent={(_, c) => <ConversationRow c={c} active={c.id === selectedId} onClick={() => select(c.id)} />}
                />
            )}

            <NewChatDialog open={newOpen} onOpenChange={setNewOpen} webReady={webReady}
                onCreated={(c) => { upsertConversation(c); select(c.id); setNewOpen(false) }} />
        </div>
    )
}

function ConversationRow({ c, active, onClick }: { c: Conversation; active: boolean; onClick: () => void }) {
    const unread = c.unread_count > 0
    const muted = isMuted(c)
    const opts = useChatOptions(c)
    return (
        <div className={`group relative flex w-full items-center border-b border-border/40 transition-colors ${active ? "bg-muted" : "hover:bg-muted/60"}`}>
            <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-left">
                <ContactAvatar c={c} size={44} />
                <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                        <span className={`truncate text-sm ${unread ? "font-semibold" : "font-medium"}`}>
                            {displayName(c)}
                            {c.blocked && <span className="ml-1.5 rounded bg-red-50 px-1 py-px text-[10px] font-medium text-red-600 dark:bg-red-950/50">blocked</span>}
                            {c.status === "closed" && !c.blocked && <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                        </span>
                        <span className={`shrink-0 text-[11px] ${unread && !muted ? "font-semibold text-[#128C7E] dark:text-[#25D366]" : "text-muted-foreground"}`}>{whenLabel(c.last_message_at)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-xs ${unread ? "text-foreground" : "text-muted-foreground"}`}>
                            {c.last_message_direction === "out" && <span className="text-muted-foreground">You: </span>}
                            {c.last_message_text || "No messages yet"}
                        </span>
                        {/* room for the hover menu so the icons never sit under it */}
                        <span className="flex shrink-0 items-center gap-1 text-muted-foreground transition-[margin] group-hover:mr-5">
                            {muted && <BellOff className="h-3.5 w-3.5" aria-label="Muted" />}
                            {c.pinned && <Pin className="h-3.5 w-3.5 rotate-45" aria-label="Pinned" />}
                            {unread && <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none text-white ${muted ? "bg-muted-foreground/60" : "bg-[#25D366]"}`}>{c.unread_count > 99 ? "99+" : c.unread_count}</span>}
                        </span>
                    </span>
                </span>
            </button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button type="button" aria-label="Chat options"
                        className="absolute bottom-2.5 right-2 flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:hidden">
                        <ChevronDown className="h-4 w-4" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem onClick={() => opts.run(c.archived ? "unarchive" : "archive")}>{c.archived ? <><ArchiveRestore className="h-4 w-4" />Unarchive chat</> : <><Archive className="h-4 w-4" />Archive chat</>}</DropdownMenuItem>
                    {muted
                        ? <DropdownMenuItem onClick={() => opts.run("unmute")}><Bell className="h-4 w-4" />Unmute notifications</DropdownMenuItem>
                        : <DropdownMenuItem onClick={opts.askMute}><BellOff className="h-4 w-4" />Mute notifications</DropdownMenuItem>}
                    <DropdownMenuItem onClick={() => opts.run(c.pinned ? "unpin" : "pin")}>{c.pinned ? <><PinOff className="h-4 w-4" />Unpin chat</> : <><Pin className="h-4 w-4" />Pin chat</>}</DropdownMenuItem>
                    {!unread && <DropdownMenuItem onClick={() => opts.run("mark_unread")}><MessageCircle className="h-4 w-4" />Mark as unread</DropdownMenuItem>}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={opts.askDelete} className="text-red-600 focus:text-red-600"><Trash2 className="h-4 w-4" />Delete chat</DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
            {opts.dialogs}
        </div>
    )
}

function NewChatDialog({ open, onOpenChange, webReady, onCreated }: {
    open: boolean; onOpenChange: (v: boolean) => void; webReady: boolean; onCreated: (c: Conversation) => void
}) {
    const channel: Channel = "web"
    const [phone, setPhone] = useState("")
    const [name, setName] = useState("")
    const [pending, start] = useTransition()

    const submit = () => start(async () => {
        const r = await startInboxConversation(channel, phone, name)
        if (!r.ok) { toast.error(r.error); return }
        onCreated(r.conversation)
        setPhone(""); setName("")
    })

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                    <DialogTitle>New chat</DialogTitle>
                    <DialogDescription>Write to a number first. It goes out from your linked WhatsApp number.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    {!webReady && (
                        <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">WhatsApp is not connected. Link your number on the Connect page first.</p>
                    )}
                    <div className="space-y-1">
                        <Label className="text-xs">Phone (with country code)</Label>
                        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="91 98765 43210" className="h-9 text-sm" autoFocus />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Name (optional)</Label>
                        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm" />
                    </div>
                    <Button onClick={submit} disabled={pending || !webReady || phone.replace(/\D/g, "").length < 8} className="w-full">
                        {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Open chat
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
