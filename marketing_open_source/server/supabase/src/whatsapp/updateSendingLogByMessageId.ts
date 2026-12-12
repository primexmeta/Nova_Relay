import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface UpdateSendingLogByMessageIdPayload {
    status: string;
    sent_at?: string;
    delivered_at?: string;
    read_at?: string;
}

export interface UpdateSendingLogByMessageIdResponse {
    success: boolean;
    error?: string;
}

/**
 * Updates a whatsapp_sending_log row matched by message_id (WhatsApp message serialized ID).
 * Used by the message_ack event listener to track delivery/read status.
 */
export const updateSendingLogByMessageId = async (
    messageId: string,
    payload: UpdateSendingLogByMessageIdPayload,
): Promise<UpdateSendingLogByMessageIdResponse> => {
    try {
        const { error } = await supabase
            .from("whatsapp_sending_log")
            .update({
                ...payload,
                updated_at: new Date().toISOString(),
            })
            .eq("message_id", messageId);

        if (error) {
            log.error(`Error updating sending log for message_id ${messageId}: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        log.error(`Unexpected error in updateSendingLogByMessageId: ${msg}`);
        return { success: false, error: msg };
    }
};
