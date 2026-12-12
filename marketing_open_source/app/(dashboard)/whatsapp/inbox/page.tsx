export const dynamic = "force-dynamic"

import { createClient } from "@/utils/supabase/server"
import { getWorkerStatus } from "@/app/wa-automation-actions"
import { InboxClient } from "@/components/inbox/inbox-client"
import { CONVERSATION_COLS, CONVERSATION_PAGE, type Conversation } from "@/lib/inbox/types"

export default async function WhatsAppInboxPage() {
    // user-scoped client: the same RLS the browser will use for pagination and realtime
    const supabase = await createClient()
    const [{ data }, status] = await Promise.all([
        supabase.from("wa_conversations").select(CONVERSATION_COLS).order("last_message_at", { ascending: false, nullsFirst: false }).limit(CONVERSATION_PAGE),
        getWorkerStatus(),
    ])

    return (
        <div className="w-full">
            <InboxClient
                initialConversations={(data ?? []) as Conversation[]}
                webReady={!!status.whatsapp_ready}
            />
        </div>
    )
}
