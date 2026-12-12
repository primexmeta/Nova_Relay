import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Update the status of an email campaign in the campaigns table.
 * Separate from the WhatsApp updateCampaignStatus which targets a different table.
 */
export const updateEmailCampaignStatus = async (
    campaignId: string,
    status: "active" | "paused" | "completed"
): Promise<void> => {
    const { error } = await supabase
        .from("campaigns")
        .update({ status })
        .eq("id", campaignId);

    if (error) {
        log.error(`Failed to update email campaign ${campaignId} status: ${error.message}`);
        throw new Error(`Failed to update campaign status: ${error.message}`);
    }
};
