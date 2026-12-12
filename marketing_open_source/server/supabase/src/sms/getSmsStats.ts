import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Check if the SMS sending rate limit has been exceeded using the sms_stats view.
 * Returns true if limit is exceeded, false otherwise.
 */
export const getSmsStats = async (): Promise<boolean | null> => {
    try {
        const { data, error } = await supabase
            .from("sms_stats")
            .select("is_limit_exceeded")
            .limit(1);

        if (error) {
            log.error(`Error fetching SMS stats: ${error.message}`);
            return null;
        }

        return (data && data.length > 0) ? (data[0]?.is_limit_exceeded ?? false) : false;
    } catch (error) {
        log.error(`Unexpected error in getSmsStats: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};
