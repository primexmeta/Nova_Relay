import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface UpdateSmsCampaignStatusResponse {
    success: boolean;
    error?: string;
}

/**
 * Update an SMS campaign's status to completed.
 */
export const updateSmsCampaignToCompleted = async (
    campaignId: string
): Promise<UpdateSmsCampaignStatusResponse> => {
    try {
        const { error } = await supabase
            .from("sms_campaigns")
            .update({ status: "completed", updated_at: new Date().toISOString() })
            .eq("id", campaignId);

        if (error) {
            log.error(`Error updating SMS campaign status: ${error.message}`);
            return { success: false, error: error.message };
        }

        return { success: true };
    } catch (error) {
        const msg = error instanceof Error ? error.message : "Unknown error";
        log.error(`Unexpected error in updateSmsCampaignToCompleted: ${msg}`);
        return { success: false, error: msg };
    }
};
