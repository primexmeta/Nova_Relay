"use client"

import { useEffect, useMemo } from "react"
import { createClient } from "@/utils/supabase/client"
import type { Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"
import { ConversationList } from "./conversation-list"
import { ChatWindow } from "./chat-window"
import { ContactInfo } from "./contact-info"

/**
 * WhatsApp inbox. Conversations and messages are read straight from Supabase in the
 * browser (RLS) and kept live with Realtime; sends and read receipts go through server
 * actions to the worker. No polling anywhere.
 */
export function InboxClient({ initialConversations, webReady }: { initialConversations: Conversation[]; webReady: boolean }) {
    const supabase = useMemo(() => createClient(), [])
    const setConversations = useInbox((s) => s.setConversations)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const selectedId = useInbox((s) => s.selectedId)
    const infoOpen = useInbox((s) => s.infoOpen)
    const selected = useInbox((s) => (s.selectedId ? s.conversations[s.selectedId] : undefined))
    const removeConversation = useInbox((s) => s.removeConversation)

    useEffect(() => { setConversations(initialConversations) }, [initialConversations, setConversations])

    // one subscription for the whole list: new chats, unread counts, last-message previews
    useEffect(() => {
        const channel = supabase
            .channel("wa-conversations")
            .on("postgres_changes", { event: "*", schema: "public", table: "wa_conversations" }, (payload) => {
                if (payload.eventType === "DELETE") {
                    const old = payload.old as Partial<Conversation>
                    if (old?.id) removeConversation(old.id)
                    return
                }
                upsertConversation(payload.new as Conversation)
            })
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }, [supabase, upsertConversation, removeConversation])

    const showInfo = infoOpen && !!selected
    return (
        <div className={`grid h-[calc(100dvh-7.5rem)] min-h-[520px] overflow-hidden rounded-xl border border-border/60 bg-card md:grid-cols-[320px_minmax(0,1fr)] ${showInfo ? "xl:grid-cols-[320px_minmax(0,1fr)_360px]" : "lg:grid-cols-[340px_minmax(0,1fr)]"}`}>
            <div className={`min-h-0 border-r border-border/60 ${selectedId ? "max-md:hidden" : ""}`}>
                <ConversationList webReady={webReady} />
            </div>
            <div className={`relative min-h-0 ${selectedId ? "" : "max-md:hidden"}`}>
                <ChatWindow supabase={supabase} />
                {/* below xl the panel slides over the chat */}
                {showInfo && (
                    <div className="absolute inset-0 z-30 border-l border-border/60 xl:hidden">
                        <ContactInfo supabase={supabase} conversation={selected} />
                    </div>
                )}
            </div>
            {showInfo && (
                <div className="hidden min-h-0 border-l border-border/60 xl:block">
                    <ContactInfo supabase={supabase} conversation={selected} />
                </div>
            )}
        </div>
    )
}
