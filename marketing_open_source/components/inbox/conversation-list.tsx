"use client"

import { useState, useTransition } from "react"
import { useShallow } from "zustand/react/shallow"
import { Virtuoso } from "react-virtuoso"
import { toast } from "sonner"
import { Loader2, MessageSquarePlus, RefreshCw, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { startInboxConversation, syncInboxChats } from "@/app/inbox-actions"
import { displayName, initialsOf, whenLabel, type Channel, type Conversation } from "@/lib/inbox/types"
import { selectVisible, useInbox } from "./store"

const FILTERS: Array<{ key: "all" | "unread" | "web" | "meta"; label: string }> = [
    { key: "all", label: "All" }, { key: "unread", label: "Unread" }, { key: "web", label: "WhatsApp Web" }, { key: "meta", label: "Meta API" },
]

export function ConversationList({ metaConfigured, webReady }: { metaConfigured: boolean; webReady: boolean }) {
    const visible = useInbox(useShallow(selectVisible))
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
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {visible.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center">
                    <p className="text-sm font-medium">No conversations{query ? " match" : " yet"}</p>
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

            <NewChatDialog open={newOpen} onOpenChange={setNewOpen} metaConfigured={metaConfigured} webReady={webReady}
                onCreated={(c) => { upsertConversation(c); select(c.id); setNewOpen(false) }} />
        </div>
    )
}

function ConversationRow({ c, active, onClick }: { c: Conversation; active: boolean; onClick: () => void }) {
    const unread = c.unread_count > 0
    return (
        <button type="button" onClick={onClick}
            className={`flex w-full items-center gap-3 border-b border-border/40 px-3 py-2.5 text-left transition-colors ${active ? "bg-violet-50" : "hover:bg-muted/60"}`}>
            <span className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${c.channel === "meta" ? "bg-sky-100 text-sky-800" : "bg-emerald-100 text-emerald-800"}`}>
                {initialsOf(c)}
                <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white ${c.channel === "meta" ? "bg-sky-500" : "bg-[#25D366]"}`} title={c.channel === "meta" ? "Meta API" : "WhatsApp Web"} />
            </span>
            <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                    <span className={`truncate text-sm ${unread ? "font-semibold" : "font-medium"}`}>
                        {displayName(c)}
                        {c.blocked && <span className="ml-1.5 rounded bg-red-50 px-1 py-px text-[10px] font-medium text-red-600">blocked</span>}
                        {c.status === "closed" && !c.blocked && <span className="ml-1.5 rounded bg-muted px-1 py-px text-[10px] font-medium text-muted-foreground">closed</span>}
                    </span>
                    <span className={`shrink-0 text-[11px] ${unread ? "font-semibold text-[#128C7E]" : "text-muted-foreground"}`}>{whenLabel(c.last_message_at)}</span>
                </span>
                <span className="flex items-center justify-between gap-2">
                    <span className={`truncate text-xs ${unread ? "text-foreground" : "text-muted-foreground"}`}>
                        {c.last_message_direction === "out" && <span className="text-muted-foreground">You: </span>}
                        {c.last_message_text || "No messages yet"}
                    </span>
                    {unread && <span className="shrink-0 rounded-full bg-[#25D366] px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{c.unread_count > 99 ? "99+" : c.unread_count}</span>}
                </span>
            </span>
        </button>
    )
}

function NewChatDialog({ open, onOpenChange, metaConfigured, webReady, onCreated }: {
    open: boolean; onOpenChange: (v: boolean) => void; metaConfigured: boolean; webReady: boolean; onCreated: (c: Conversation) => void
}) {
    const [channel, setChannel] = useState<Channel>(webReady || !metaConfigured ? "web" : "meta")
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
                    <DialogDescription>Write to a number first. On the Meta API the person must have messaged you in the last 24 hours, otherwise Meta needs an approved template.</DialogDescription>
                </DialogHeader>
                <div className="space-y-3">
                    <div className="flex gap-1.5">
                        {([["web", "WhatsApp Web", webReady], ["meta", "Meta API", metaConfigured]] as const).map(([v, label, ok]) => (
                            <button key={v} type="button" disabled={!ok} onClick={() => setChannel(v)}
                                className={`rounded-md border px-3 py-1.5 text-xs disabled:opacity-40 ${channel === v ? "border-violet-600 bg-violet-600 text-white" : "border-border/60 text-muted-foreground"}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Phone (with country code)</Label>
                        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="91 98765 43210" className="h-9 text-sm" autoFocus />
                    </div>
                    <div className="space-y-1">
                        <Label className="text-xs">Name (optional)</Label>
                        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-9 text-sm" />
                    </div>
                    <Button onClick={submit} disabled={pending || phone.replace(/\D/g, "").length < 8} className="w-full">
                        {pending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}Open chat
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    )
}
