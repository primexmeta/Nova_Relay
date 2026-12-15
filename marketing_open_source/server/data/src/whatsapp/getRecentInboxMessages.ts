import { db } from "../../../config";
import { log } from "../../../config";
import type { InboxMessage } from "./insertInboxMessage";

export interface GetRecentInboxMessagesOptions {
    /** Filter by status, e.g. "received" (incoming), "pending", "sent", "failed". */
    status?: string;
    /** Filter by chat/number (to_number column). */
    toNumber?: string;
    limit?: number;
}

/**
 * List recent rows from whatsapp_inbox_messages, newest first.
 * Powers the MCP `wa_list_inbox_messages` tool.
 */
export const getRecentInboxMessages = async (
    options: GetRecentInboxMessagesOptions = {}
): Promise<InboxMessage[]> => {
    const { status, toNumber, limit = 50 } = options;
    try {
        let query = db
            .from("whatsapp_inbox_messages")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(limit);

        if (status) query = query.eq("status", status);
        if (toNumber) query = query.eq("to_number", toNumber);

        const { data, error } = await query;
        if (error) {
            log.error(`Error fetching inbox messages: ${error.message}`);
            return [];
        }
        return data ?? [];
    } catch (error) {
        log.error(`Unexpected error in getRecentInboxMessages: ${error instanceof Error ? error.message : String(error)}`);
        return [];
    }
};
