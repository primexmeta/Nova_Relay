import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface UpdateSmsSendingLogStatusResponse {
    success: boolean;
    error?: string;
}

/**
 * Update an SMS sending log entry's status.
 */
export const updateSmsSendingLogStatus = async (
    id: string,
    status: string,
    extras: { message_sid?: string; error_message?: string } = {}
): Promise<UpdateSmsSendingLogStatusResponse> => {
    try {
        const { error } = await supabase
            .from("sms_sending_log")
            .update({
                status,
                sent_at: status === "sent" ? new Date().toISOString() : undefined,
                message_sid: extras.message_sid ?? null,
                error_message: extras.error_message ?? null,
                updated_at: new Date().toISOString(),
            })
            .eq("id", id);

        if (error) {
            log.error(`Error updating SMS sending log status: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        log.error(`Unexpected error in updateSmsSendingLogStatus: ${msg}`);
        return { success: false, error: msg };
    }
};
