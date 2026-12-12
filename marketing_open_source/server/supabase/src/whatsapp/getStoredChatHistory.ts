import { supabaseAdmin as supabase, log } from "../../../config";

export interface StoredChatMessage {
    id: string;
    fromMe: boolean;
    body: string | null;
    /** unix seconds */
    timestamp: number;
    type: string;
}

/**
 * Last `limit` messages of a contact on a channel that has no live chat to read from
 * (the Meta API). Read from the inbox tables (wa_messages), oldest → newest.
 */
export const getStoredChatHistory = async (chatId: string, channel: "meta", limit = 20): Promise<StoredChatMessage[]> => {
    const { data, error } = await supabase
        .from("wa_messages")
        .select("id, wa_message_id, direction, body, type, created_at")
        .eq("chat_id", chatId)
        .eq("channel", channel)
        .order("created_at", { ascending: false })
        .limit(limit);
    if (error) {
        log.error(`getStoredChatHistory ${chatId}: ${error.message}`);
        return [];
    }
    return (data ?? [])
        .map((row: any) => ({
            id: String(row.wa_message_id ?? row.id),
            fromMe: row.direction === "out",
            body: row.body ?? null,
            timestamp: Math.floor(Date.parse(row.created_at) / 1000),
            type: String(row.type ?? "text"),
        }))
        .sort((a, b) => a.timestamp - b.timestamp);
};
