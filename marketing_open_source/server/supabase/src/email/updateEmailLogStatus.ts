import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export type EmailLogStatus = "pending" | "processing" | "sent" | "failed";

/**
 * Update the status of an email log entry.
 */
export const updateEmailLogStatus = async (
    jobId: string,
    status: EmailLogStatus,
    errorMessage?: string
): Promise<void> => {
    const updateData: Record<string, any> = {
        status,
        sent_at: status === "sent" ? new Date().toISOString() : null,
        error_message: errorMessage ?? null,
    };

    const { error } = await supabase
        .from("email_sending_log")
        .update(updateData)
        .eq("id", jobId);

    if (error) {
        log.error(`Failed to update email log status: ${error.message}`);
        throw new Error(`Failed to update email log status: ${error.message}`);
    }
};
