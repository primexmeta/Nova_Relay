"use client"

import { useEffect, useMemo } from "react"
import { createClient } from "@/utils/supabase/client"
import type { Conversation } from "@/lib/inbox/types"
import { useInbox } from "./store"
import { ConversationList } from "./conversation-list"
import { ChatWindow } from "./chat-window"

/**
 * WhatsApp inbox. Conversations and messages are read straight from Supabase in the
 * browser (RLS) and kept live with Realtime; sends and read receipts go through server
 * actions to the worker. No polling anywhere.
 */
export function InboxClient({ initialConversations, metaConfigured, webReady, workspaceId }: { initialConversations: Conversation[]; metaConfigured: boolean; webReady: boolean; workspaceId: string }) {
    const supabase = useMemo(() => createClient(), [])
    const setConversations = useInbox((s) => s.setConversations)
    const upsertConversation = useInbox((s) => s.upsertConversation)
    const selectedId = useInbox((s) => s.selectedId)

    useEffect(() => { setConversations(initialConversations) }, [initialConversations, setConversations])

    // one subscription for the whole list: new chats, unread counts, last-message previews
    useEffect(() => {
        const channel = supabase
            .channel("wa-conversations")
            .on("postgres_changes", { event: "*", schema: "public", table: "wa_conversations" }, (payload) => {
                if (payload.eventType === "DELETE") return
                // row-level security already limits the stream to workspaces this person belongs to; a person in
                // several would otherwise see the other workspace's chats appear in this one
                if ((payload.new as { workspace_id?: string }).workspace_id !== workspaceId) return
                upsertConversation(payload.new as Conversation)
            })
            .subscribe()
        return () => { supabase.removeChannel(channel) }
    }, [supabase, upsertConversation, workspaceId])

    return (
        <div className="grid h-[calc(100dvh-7.5rem)] min-h-[520px] overflow-hidden rounded-xl border border-border/60 bg-card md:grid-cols-[340px_minmax(0,1fr)]">
            <div className={`min-h-0 border-r border-border/60 ${selectedId ? "max-md:hidden" : ""}`}>
                <ConversationList metaConfigured={metaConfigured} webReady={webReady} />
            </div>
            <div className={`min-h-0 ${selectedId ? "" : "max-md:hidden"}`}>
                <ChatWindow supabase={supabase} />
            </div>
        </div>
    )
}
