import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Get the count of pending emails remaining for a specific email campaign.
 * Used to determine if a campaign should be marked as completed.
 */
export const getEmailCampaignPendingCount = async (campaignId: string): Promise<number> => {
    const { count, error } = await supabase
        .from("email_sending_log")
        .select("*", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .eq("status", "pending");

    if (error) {
        log.error(`Failed to count pending emails for campaign ${campaignId}: ${error.message}`);
        throw new Error(`Failed to count pending emails: ${error.message}`);
    }

    return count ?? 0;
};
