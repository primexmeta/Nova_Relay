"use client"

import { useState, useTransition } from "react"
import { useShallow } from "zustand/react/shallow"
import { Virtuoso } from "react-virtuoso"
import { toast } from "sonner"
import {
    AlertCircle, ArchiveRestore, ArrowLeft, Bell, BellOff, Check, CheckCheck, ChevronDown, Clock, Heart, HeartOff, Loader2, MessageCircle,
    MessageSquarePlus, MoreVertical, Pin, PinOff, Plus, RefreshCw, Search, Trash2, X,
} from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { useChatOptions } from "./chat-options"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { startInboxConversation, syncInboxChats, updateInboxConversation } from "@/app/inbox-actions"
import { displayName, isMuted, whenLabel, type Channel, type Conversation, type MessageStatus } from "@/lib/inbox/types"
import { selectLists, selectVisible, useInbox, type Filter } from "./store"
import { ContactAvatar } from "./contact-avatar"
import { ArchiveTrayIcon } from "./wa-icons"

export function ConversationList({ webReady }: { webReady: boolean }) {
    const visible = useInbox(useShallow(selectVisible))
    const counts = useInbox(useShallow((s) => {
        const all = Object.values(s.conversations)
        return {
            archived: all.filter((c) => c.archived).length,
            unread: all.filter((c) => !c.archived && c.unread_count > 0).length,
            groups: all.filter((c) => !c.archived && c.is_group && c.unread_count > 0).length,
            favorites: all.filter((c) => !c.archived && c.favorite).length,
        }
    }))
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

    const chips: Array<{ key: Filter; label: string; count?: number }> = [
        { key: "all", label: "All" },
        { key: "unread", label: "Unread", count: counts.unread },
        { key: "favorites", label: "Favorites", count: counts.favorites },
        { key: "groups", label: "Groups", count: counts.groups },
    ]
    const lists = useInbox(useShallow(selectLists))
    for (const l of lists) chips.push({ key: `list:${l}`, label: l, count: undefined })
    const [newListOpen, setNewListOpen] = useState(false)
    const archivedView = filter === "archived"

    return (
        <div className="flex h-full flex-col bg-card">
            {archivedView ? (
                <div className="flex items-center gap-4 px-4 pb-3 pt-4">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setFilter("all")} aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></Button>
                    <h2 className="text-lg font-semibold">Archived</h2>
                </div>
            ) : (
                <div className="space-y-3 px-4 pb-2 pt-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-xl font-bold text-[#128C7E] dark:text-[#25D366]">Chats</h2>
                        <div className="flex items-center gap-1">
                            <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" onClick={() => setNewOpen(true)} title="New chat" aria-label="New chat">
                                <MessageSquarePlus className="h-5 w-5" />
                            </Button>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full" aria-label="Menu"><MoreVertical className="h-5 w-5" /></Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-56">
                                    <DropdownMenuItem onClick={() => setNewOpen(true)}><MessageSquarePlus className="h-4 w-4" />New chat</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setFilter("archived")}><ArchiveTrayIcon className="h-4 w-4" />Archived chats</DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setFilter("favorites")}><Heart className="h-4 w-4" />Favorites</DropdownMenuItem>
                                    {webReady && <DropdownMenuItem onClick={sync} disabled={syncing}>{syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}Sync chats from phone</DropdownMenuItem>}
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </div>
                    </div>
                    <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search or start a new chat"
                            className="h-9 w-full rounded-full border-0 bg-muted/70 pl-10 pr-9 text-sm outline-none ring-1 ring-transparent placeholder:text-muted-foreground focus:bg-card focus:ring-[#25D366]/60" />
                        {query && <button type="button" onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground" aria-label="Clear search"><X className="h-4 w-4" /></button>}
                    </div>
                    <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {chips.map((f) => {
                            const active = filter === f.key
                            return (
                                <button key={f.key} type="button" onClick={() => setFilter(f.key)}
                                    className={`shrink-0 rounded-full border px-3 py-1 text-[13px] transition-colors ${active
                                        ? "border-transparent bg-[#D9FDD3] font-medium text-[#0A6B3A] dark:bg-[#103529] dark:text-[#25D366]"
                                        : "border-border text-muted-foreground hover:bg-muted/60"}`}>
                                    {f.label}{f.count ? <span className="ml-1 text-[11px]">{f.count}</span> : null}
                                </button>
                            )
                        })}
                        <button type="button" onClick={() => setNewListOpen(true)} aria-label="New list" title="New list"
                            className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground hover:bg-muted/60"><Plus className="h-4 w-4" /></button>
                    </div>
                </div>
            )}

            {!archivedView && counts.archived > 0 && !query && (
                <button type="button" onClick={() => setFilter("archived")} className="flex items-center gap-6 px-6 py-3 text-left hover:bg-muted/60">
                    <ArchiveTrayIcon className="h-5 w-5 text-[#128C7E] dark:text-[#25D366]" />
                    <span className="flex-1 text-[15px]">Archived</span>
                    <span className="text-xs text-muted-foreground">{counts.archived}</span>
                </button>
            )}
            {archivedView && <p className="px-6 pb-2 text-center text-xs text-muted-foreground">These chats stay archived when new messages arrive.</p>}

            {visible.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
                    <p className="text-sm font-medium">{EMPTY[filter] && !query ? EMPTY[filter] : `No chats${query ? " match" : " yet"}`}</p>
                    <p className="text-xs text-muted-foreground">{query ? "Try another name or number." : filter === "favorites" ? "Add a chat to favorites from its menu." : filter === "all" ? "They appear here as soon as someone messages your number." : ""}</p>
                </div>
            ) : (
                <Virtuoso
                    className="flex-1"
                    data={visible}
                    computeItemKey={(_, c) => c.id}
                    itemContent={(_, c) => <ConversationRow c={c} active={c.id === selectedId} onClick={() => select(c.id)} />}
                />
            )}

            {newListOpen && <NewListDialog onClose={() => setNewListOpen(false)} onCreated={(name) => setFilter(`list:${name}`)} />}
            <NewChatDialog open={newOpen} onOpenChange={setNewOpen} webReady={webReady}
                onCreated={(c) => { upsertConversation(c); select(c.id); setNewOpen(false) }} />
        </div>
    )
}

/** "+" chip: name a list and pick the chats in it, like WhatsApp's custom lists. */
function NewListDialog({ onClose, onCreated }: { onClose: () => void; onCreated: (name: string) => void }) {
    const conversations = useInbox((s) => s.conversations)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const [name, setName] = useState("")
    const [q, setQ] = useState("")
    const [chosen, setChosen] = useState<Set<string>>(new Set())
    const [busy, setBusy] = useState(false)
    const list = selectVisible({ conversations, query: q, filter: "all" } as Parameters<typeof selectVisible>[0]).slice(0, 300)
    const save = async () => {
        const n = name.trim().slice(0, 40)
        if (!n || !chosen.size) return
        setBusy(true)
        for (const id of chosen) {
            const c = conversations[id]
            if (!c) continue
            const r = await updateInboxConversation(id, { labels: [...new Set([...(c.labels ?? []), n])] })
            if (r.ok) upsertConversation(r.conversation)
        }
        setBusy(false)
        toast.success(`List “${n}” created`)
        onCreated(n)
        onClose()
    }
    return (
        <Dialog open onOpenChange={(v) => !v && onClose()}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle>New list</DialogTitle>
                    <DialogDescription>Give it a name and pick its chats. It shows as a filter above your chats.</DialogDescription>
                </DialogHeader>
                <div className="space-y-1.5">
                    <Label htmlFor="list-name">List name</Label>
                    <Input id="list-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="e.g. Clients" />
                </div>
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search chats" className="h-9 text-sm" />
                <ul className="-mx-2 max-h-72 overflow-y-auto">
                    {list.map((c) => {
                        const on = chosen.has(c.id)
                        return (
                            <li key={c.id}>
                                <button type="button" onClick={() => { const n = new Set(chosen); if (on) n.delete(c.id); else n.add(c.id); setChosen(n) }}
                                    className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted/60">
                                    <ContactAvatar c={c} size={34} />
                                    <span className="min-w-0 flex-1 truncate text-sm">{displayName(c)}</span>
                                    <span className={`flex h-[18px] w-[18px] items-center justify-center rounded-[4px] border-2 ${on ? "border-[#25D366] bg-[#25D366] text-white" : "border-muted-foreground/50"}`}>{on && <Check className="h-3 w-3" strokeWidth={3} />}</span>
                                </button>
                            </li>
                        )
                    })}
                </ul>
                <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{chosen.size} selected</span>
                    <Button onClick={save} disabled={busy || !name.trim() || !chosen.size}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Create list</Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}

const EMPTY: Partial<Record<Filter, string>> = {
    unread: "No unread chats", favorites: "No favorites yet", groups: "No groups", archived: "No archived chats",
}

function ListTicks({ status }: { status: MessageStatus | null }) {
    if (status === "pending") return <Clock className="h-3.5 w-3.5 shrink-0" />
    if (status === "failed") return <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
    if (status === "read") return <CheckCheck className="h-4 w-4 shrink-0 text-sky-500" />
    if (status === "delivered") return <CheckCheck className="h-4 w-4 shrink-0" />
    if (status === "sent") return <Check className="h-4 w-4 shrink-0" />
    return null
}

function ConversationRow({ c, active, onClick }: { c: Conversation; active: boolean; onClick: () => void }) {
    const unread = c.unread_count > 0
    const muted = isMuted(c)
    const opts = useChatOptions(c)
    const out = c.last_message_direction === "out"
    return (
        <div className={`group relative mx-2 flex items-center rounded-lg transition-colors ${active ? "bg-muted" : "hover:bg-muted/60"}`}>
            <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 py-0 pl-3 text-left">
                <ContactAvatar c={c} size={49} />
                <span className="min-w-0 flex-1 border-b border-border/50 py-3 pr-3 group-last:border-0">
                    <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] text-foreground">
                            {displayName(c)}
                            {c.blocked && <span className="ml-1.5 rounded bg-red-50 px-1 py-px text-[10px] font-medium text-red-600 dark:bg-red-950/50">blocked</span>}
                            {c.status === "closed" && !c.blocked && <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                        </span>
                        <span className={`shrink-0 text-xs ${unread && !muted ? "font-medium text-[#1FA855] dark:text-[#25D366]" : "text-muted-foreground"}`}>{whenLabel(c.last_message_at)}</span>
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
                            {out && <ListTicks status={c.last_message_status} />}
                            <span className="truncate">
                                {c.is_group && !out && c.last_message_sender && <span>{c.last_message_sender}: </span>}
                                {out && c.is_group && <span>You: </span>}
                                {c.last_message_text || (c.is_group ? `${c.participants_count ?? ""} members` : "")}
                            </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground transition-[margin] group-hover:mr-6">
                            {muted && <BellOff className="h-4 w-4" aria-label="Muted" />}
                            {c.favorite && <Heart className="h-3.5 w-3.5 fill-current" aria-label="Favorite" />}
                            {c.pinned && <Pin className="h-4 w-4 rotate-45" aria-label="Pinned" />}
                            {unread && <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] font-semibold leading-tight text-white ${muted ? "bg-muted-foreground/60" : "bg-[#25D366] dark:text-[#111B21]"}`}>{c.unread_count > 999 ? "999+" : c.unread_count}</span>}
                        </span>
                    </span>
                </span>
            </button>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button type="button" aria-label="Chat options"
                        className="absolute bottom-3 right-3 flex h-6 w-6 items-center justify-center rounded-full text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:hidden">
                        <ChevronDown className="h-5 w-5" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => opts.run(c.archived ? "unarchive" : "archive")}>{c.archived ? <><ArchiveRestore className="h-4 w-4" />Unarchive chat</> : <><ArchiveTrayIcon className="h-4 w-4" />Archive chat</>}</DropdownMenuItem>
                    {muted
                        ? <DropdownMenuItem onClick={() => opts.run("unmute")}><Bell className="h-4 w-4" />Unmute notifications</DropdownMenuItem>
                        : <DropdownMenuItem onClick={opts.askMute}><BellOff className="h-4 w-4" />Mute notifications</DropdownMenuItem>}
                    <DropdownMenuItem onClick={() => opts.run(c.pinned ? "unpin" : "pin")}>{c.pinned ? <><PinOff className="h-4 w-4" />Unpin chat</> : <><Pin className="h-4 w-4" />Pin chat</>}</DropdownMenuItem>
                    {!unread && <DropdownMenuItem onClick={() => opts.run("mark_unread")}><MessageCircle className="h-4 w-4" />Mark as unread</DropdownMenuItem>}
                    <DropdownMenuItem onClick={() => opts.run(c.favorite ? "unfavorite" : "favorite")}>{c.favorite ? <><HeartOff className="h-4 w-4" />Remove from favorites</> : <><Heart className="h-4 w-4" />Add to favorites</>}</DropdownMenuItem>
                    {!c.is_group && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem onClick={opts.askDelete} className="text-red-600 focus:text-red-600"><Trash2 className="h-4 w-4" />Delete chat</DropdownMenuItem>
                        </>
                    )}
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
