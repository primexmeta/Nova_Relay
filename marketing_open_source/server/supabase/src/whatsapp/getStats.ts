import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Get statistics to check if message limit has been exceeded
 * @returns Boolean indicating if the message limit is exceeded
 */
export const getStats = async (): Promise<boolean | null> => {
    try {
        const { data, error } = await supabase
            .from("updates_stats")
            .select("is_limit_exceeded")
            .limit(1);

        if (error) {
            log.error(`Error fetching stats: ${error.message}`);
            return null;
        }

        return (data && data.length > 0) ? (data[0]?.is_limit_exceeded ?? null) : null;
    } catch (error) {
        log.error(`Unexpected error in getStats: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};
