import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface InsertInboxMessageData {
    to_number: string;
    message_body?: string;
    media_url?: string;
    execution_time?: string;
    raw_data?: Record<string, any>;
    /** 'received' for incoming messages from users, 'pending' (default) for outgoing scheduled messages */
    status?: string;
}

export interface InboxMessage {
    id: string;
    to_number: string;
    message_body: string | null;
    media_url: string | null;
    timestamp: string;
    status: string | null;
    execution_time: string | null;
    raw_data: Record<string, any> | null;
    created_at: string;
    updated_at: string;
}

/**
 * Insert a new message into whatsapp_inbox_messages table
 * Status is automatically set to 'pending'
 * @param data - Message data to insert
 * @returns Inserted message or null
 */
export const insertInboxMessage = async (
    data: InsertInboxMessageData
): Promise<InboxMessage | null> => {
    try {
        const { data: insertedData, error } = await supabase
            .from("whatsapp_inbox_messages")
            .insert({
                to_number: data.to_number,
                message_body: data.message_body || null,
                media_url: data.media_url || null,
                execution_time: data.execution_time || new Date().toISOString(),
                status: data.status ?? "pending",
                raw_data: data.raw_data || null,
            })
            .select()
            .single();

        if (error) {
            log.error(`Error inserting inbox message: ${error.message}`);
            return null;
        }

        return insertedData;
    } catch (error) {
        log.error("Unexpected error in insertInboxMessage");
        return null;
    }
};
