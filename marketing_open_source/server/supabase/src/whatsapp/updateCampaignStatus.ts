import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";
import type { CampaignStatus } from "./getOldestActiveCampaignWithContact";

export interface UpdateCampaignStatusResponse {
    success: boolean;
    error?: string;
}

/**
 * Updates a campaign's status to completed
 * @param campaignId - The UUID of the campaign to update
 * @returns Success status and optional error message
 */
export const updateCampaignToCompleted = async (
    campaignId: string
): Promise<UpdateCampaignStatusResponse> => {
    try {
        const { error } = await supabase
            .from("whatsapp_campaigns")
            .update({ status: "completed" as CampaignStatus })
            .eq("id", campaignId);

        if (error) {
            log.error(`Error updating campaign status: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
        log.error(`Unexpected error in updateCampaignToCompleted: ${errorMessage}`);
        return { success: false, error: errorMessage };
    }
};

/**
 * Update a WhatsApp campaign's status (active / paused / completed).
 * Used by the MCP `wa_set_campaign_status` tool to start/pause/complete campaigns.
 * @param campaignId - The UUID of the campaign to update
 * @param status - The new status
 */
export const updateWhatsappCampaignStatus = async (
    campaignId: string,
    status: "active" | "paused" | "completed"
): Promise<UpdateCampaignStatusResponse> => {
    try {
        const { error } = await supabase
            .from("whatsapp_campaigns")
            .update({ status: status as CampaignStatus })
            .eq("id", campaignId);

        if (error) {
            log.error(`Error updating WhatsApp campaign ${campaignId} status: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
        log.error(`Unexpected error in updateWhatsappCampaignStatus: ${errorMessage}`);
        return { success: false, error: errorMessage };
    }
};
