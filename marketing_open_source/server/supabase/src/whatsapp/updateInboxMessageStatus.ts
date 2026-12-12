import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Update inbox message status
 * @param messageId - ID of the message to update
 * @param status - The status to set (e.g., "sent", "failed", "pending")
 * @returns true if updated successfully, false otherwise
 */
export const updateInboxMessageStatus = async (
    messageId: string,
    status: string
): Promise<boolean> => {
    try {
        const { error } = await supabase
            .from("whatsapp_inbox_messages")
            .update({
                status: status,
            })
            .eq("id", messageId);

        if (error) {
            log.error(`Error updating inbox message status: ${error.message}`);
            return false;
        }

        return true;
    } catch (error) {
        log.error("Unexpected error in updateInboxMessageStatus");
        return false;
    }
};

/**
 * Update inbox message status to 'sent'
 * @param messageId - ID of the message to update
 * @returns true if updated successfully, false otherwise
 */
export const updateInboxMessageToSent = async (
    messageId: string
): Promise<boolean> => {
    return updateInboxMessageStatus(messageId, "sent");
};
