"use client"

import { useEffect, useMemo, useSyncExternalStore } from "react"
import { createDbClient } from "@/lib/db/remote";
import { CONVERSATION_COLS, CONVERSATION_PAGE, type Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"
import { ConversationList } from "./conversation-list"
import { ChatWindow } from "./chat-window"
import { ContactInfo } from "./contact-info"
import { PersonInfo } from "./person-info"

/**
 * WhatsApp inbox. Conversations and messages are read straight from the database in the
 * browser (RLS) and kept live with Realtime; sends and read receipts go through server
 * actions to the worker. No polling anywhere.
 */
/** true at Tailwind's xl width and up, where the info panel gets its own column */
const XL = "(min-width: 1280px)"
const useWide = () => useSyncExternalStore(
    (cb) => { const q = window.matchMedia(XL); q.addEventListener("change", cb); return () => q.removeEventListener("change", cb) },
    () => window.matchMedia(XL).matches,
    () => false,
)

export function InboxClient({ initialConversations, webReady }: { initialConversations: Conversation[]; webReady: boolean }) {
    const db = useMemo(() => createDbClient(), [])
    const setConversations = useInbox((s) => s.setConversations)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const selectedId = useInbox((s) => s.selectedId)
    const infoOpen = useInbox((s) => s.infoOpen)
    const selected = useInbox((s) => (s.selectedId ? s.conversations[s.selectedId] : undefined))
    const removeConversation = useInbox((s) => s.removeConversation)

    useEffect(() => { setConversations(initialConversations) }, [initialConversations, setConversations])

    // one subscription for the whole list: new chats, unread counts, last-message previews
    useEffect(() => {
        const channel = db
            .channel("wa-conversations")
            .on("postgres_changes", { event: "*", schema: "public", table: "wa_conversations" }, (payload) => {
                if (payload.eventType === "DELETE") {
                    const old = payload.old as Partial<Conversation>
                    if (old?.id) removeConversation(old.id)
                    return
                }
                upsertConversation(payload.new as Conversation)
            })
            // back after a break in the live connection: load the list again so missed chats and counts show
            .onResync(async () => {
                const { data } = await db.from("wa_conversations").select(CONVERSATION_COLS)
                    .order("last_message_at", { ascending: false, nullsFirst: false }).limit(CONVERSATION_PAGE)
                if (data) setConversations(data as Conversation[])
            })
            .subscribe()
        return () => { db.removeChannel(channel) }
    }, [db, upsertConversation, removeConversation, setConversations])

    const person = useInbox((s) => s.person)
    const wide = useWide()
    const showInfo = infoOpen && !!selected
    // a group member's profile replaces the group's info until you go back
    const panel = showInfo ? (person ? <PersonInfo key={person} db={db} id={person} /> : <ContactInfo db={db} conversation={selected} />) : null
    return (
        <div className={`wa-inbox grid h-[calc(100dvh-7.5rem)] min-h-[520px] overflow-hidden rounded-xl border border-border/60 bg-card grid-cols-[minmax(0,1fr)] md:grid-cols-[320px_minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)] ${showInfo ? "xl:grid-cols-[340px_minmax(0,1fr)_360px]" : ""}`}>
            <div className={`min-h-0 border-r border-border/60 ${selectedId ? "max-md:hidden" : ""}`}>
                <ConversationList webReady={webReady} />
            </div>
            <div className={`relative min-h-0 min-w-0 ${selectedId ? "" : "max-md:hidden"}`}>
                <ChatWindow db={db} />
                {/* below xl the panel slides over the chat */}
                {showInfo && !wide && (
                    <div className="absolute inset-0 z-30 border-l border-border/60">
                        {panel}
                    </div>
                )}
            </div>
            {showInfo && wide && (
                <div className="min-h-0 border-l border-border/60">
                    {panel}
                </div>
            )}
        </div>
    )
}
