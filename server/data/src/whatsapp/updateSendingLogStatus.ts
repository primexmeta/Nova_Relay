import { db } from "../../../config";
import { log } from "../../../config";

export interface UpdateSendingLogStatusResponse {
    success: boolean;
    error?: string;
}

/**
 * Updates a sending log entry status
 * @param id - The log ID to update
 * @param status - The status to set (e.g., "sent", "failed", "pending")
 * @returns Success status and optional error message
 */
export const updateSendingLogStatus = async (
    id: string,
    status: string,
    details: { messageId?: string | null; error?: string | null } = {},
): Promise<UpdateSendingLogStatusResponse> => {
    try {
        // message_id links the row to WhatsApp's delivery and read receipts (message_ack); a failed row keeps the
        // reason and gets no "sent at" time
        const patch: Record<string, unknown> = { status }
        if (status === "sent") patch.sent_at = new Date().toISOString()
        if (details.messageId) patch.message_id = details.messageId
        if (details.error) patch.error_message = details.error.slice(0, 500)
        const { error } = await db
            .from("whatsapp_sending_log")
            .update(patch)
            .eq("id", id);

        if (error) {
            log.error(`Error updating sending log status: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
        log.error(`Unexpected error in updateSendingLogStatus: ${errorMessage}`);
        return { success: false, error: errorMessage };
    }
};
