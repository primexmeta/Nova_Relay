import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface InboxStatsResponse {
    updates_count: number;
    message_count: number;
    time_frame_minutes: number;
    is_limit_exceeded: boolean;
}

/**
 * Get inbox message stats to check if limit is exceeded
 * @returns true if limit exceeded, false otherwise
 */
export const getInboxStats = async (): Promise<boolean> => {
    try {
        const { data, error } = await supabase
            .from("inbox_updates_stats")
            .select("is_limit_exceeded")
            .limit(1);

        if (error) {
            log.error(`Error fetching inbox stats: ${error.message}`);
            return false;
        }

        return data?.[0]?.is_limit_exceeded || false;
    } catch (error) {
        log.error("Unexpected error in getInboxStats");
        return false;
    }
};
