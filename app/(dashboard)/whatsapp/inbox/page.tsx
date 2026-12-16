export const dynamic = "force-dynamic"

import { getDb } from "@/lib/db";
import { getWorkerStatus } from "@/app/wa-automation-actions"
import { InboxClient } from "@/components/inbox/inbox-client"
import { CONVERSATION_COLS, CONVERSATION_PAGE, type Conversation } from "@/lib/inbox/types"

export default async function WhatsAppInboxPage() {
    // user-scoped client: the same RLS the browser will use for pagination and realtime
    const db = getDb()
    const [{ data }, status] = await Promise.all([
        db.from("wa_conversations").select(CONVERSATION_COLS).order("last_message_at", { ascending: false, nullsFirst: false }).limit(CONVERSATION_PAGE),
        getWorkerStatus(),
    ])

    return (
        <div className="flex min-h-0 w-full flex-1 flex-col">
            <InboxClient
                initialConversations={(data ?? []) as Conversation[]}
                webReady={!!status.whatsapp_ready}
            />
        </div>
    )
}
