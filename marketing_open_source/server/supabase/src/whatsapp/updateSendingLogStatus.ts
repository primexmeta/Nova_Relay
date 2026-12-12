import { supabaseAdmin as supabase } from "../../../config";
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
): Promise<UpdateSendingLogStatusResponse> => {
    try {
        const { error } = await supabase
            .from("whatsapp_sending_log")
            .update({
                status: status,
                sent_at: new Date().toISOString(),
            })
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
