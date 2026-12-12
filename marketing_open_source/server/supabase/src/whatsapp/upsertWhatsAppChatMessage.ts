import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface WhatsAppChatMessageData {
    wa_message_id: string;
    contact_number: string; // always the contact's number (not ours), e.g. "919876543210@c.us"
    message_body: string | null;
    from_me: boolean;
    timestamp: string; // ISO string
    raw_data: Record<string, any>;
}

/**
 * Inserts a WhatsApp chat message into whatsapp_inbox_messages if it does not
 * already exist (checked by raw_data->>'id' = wa_message_id).
 * Used to sync full chat history (sent + received) for AI context.
 */
export const upsertWhatsAppChatMessage = async (
    data: WhatsAppChatMessageData
): Promise<void> => {
    try {
        // Check if already synced
        const { data: existing, error: fetchError } = await supabase
            .from("whatsapp_inbox_messages")
            .select("id")
            .eq("raw_data->>id", data.wa_message_id)
            .maybeSingle();

        if (fetchError) {
            log.error(`Error checking existing chat message ${data.wa_message_id}: ${fetchError.message}`);
            return;
        }

        if (existing) return; // already synced

        const { error } = await supabase
            .from("whatsapp_inbox_messages")
            .insert({
                to_number: data.contact_number,
                message_body: data.message_body,
                timestamp: data.timestamp,
                status: data.from_me ? "sent" : "received",
                raw_data: {
                    ...data.raw_data,
                    id: data.wa_message_id,
                    from_me: data.from_me,
                },
            });

        if (error) {
            log.error(`Error syncing chat message ${data.wa_message_id}: ${error.message}`);
        }
    } catch (error) {
        log.error(`Unexpected error in upsertWhatsAppChatMessage: ${error instanceof Error ? error.message : String(error)}`);
    }
};
