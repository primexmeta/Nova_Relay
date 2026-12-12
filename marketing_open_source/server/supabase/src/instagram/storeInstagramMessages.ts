import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface InstagramInboxMessage {
    message_id: string;
    conversation_id: string;
    from_id?: string | null;
    to_id?: string | null;
    text?: string | null;
    created_time?: string | null;
}

/**
 * Upsert Instagram DM messages into `instagram_inbox` (dedup by message_id).
 * Powers the MCP `ig_sync_inbox` tool. Pull-based — call it on a schedule or on
 * demand. Silently no-ops if the table is missing
 * (run supabase/migrations/00011_instagram_inbox.sql).
 * @returns number of rows upserted
 */
export const storeInstagramMessages = async (
    messages: InstagramInboxMessage[]
): Promise<number> => {
    if (!messages.length) return 0;
    try {
        const rows = messages.map((m) => ({
            message_id: m.message_id,
            conversation_id: m.conversation_id,
            from_id: m.from_id ?? null,
            to_id: m.to_id ?? null,
            text: m.text ?? null,
            created_time: m.created_time ?? null,
        }));

        const { data, error } = await supabase
            .from("instagram_inbox")
            .upsert(rows, { onConflict: "message_id" })
            .select("message_id");

        if (error) {
            log.debug(`instagram_inbox upsert skipped: ${error.message}`);
            return 0;
        }
        return data?.length ?? 0;
    } catch (error) {
        log.debug(`instagram_inbox upsert error: ${error instanceof Error ? error.message : String(error)}`);
        return 0;
    }
};
