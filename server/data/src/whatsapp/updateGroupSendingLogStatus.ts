import { db } from "../../../config";
import { log } from "../../../config";
import type { ContactStatus } from "./getOldestActiveCampaignWithContact";

export interface UpdateGroupSendingLogResult {
    success: boolean;
    error?: string;
}

/**
 * Updates the status of a group sending log entry
 * @param logId - The ID of the group sending log entry to update
 * @param status - The new status to set
 * @returns Object indicating success or failure
 */
export const updateGroupSendingLogStatus = async (
    logId: number,
    status: ContactStatus,
    messageId?: string
): Promise<UpdateGroupSendingLogResult> => {
    try {
        const { error } = await db
            .from("whatsapp_group_sending_log")
            .update(messageId ? { status, message_id: messageId } : { status })
            .eq("id", logId);

        if (error) {
            log.error(`Failed to update group sending log ${logId}: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        log.error(`Unexpected error updating group sending log: ${errorMessage}`);
        return { success: false, error: errorMessage };
    }
};
