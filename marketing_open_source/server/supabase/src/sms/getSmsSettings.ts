import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface SmsSettings {
    id: string;
    message_count: number;
    time_frame_minutes: number;
    break_min_minutes: number;
    break_max_minutes: number;
    created_at: string | null;
    updated_at: string | null;
}

/**
 * Get SMS rate limit settings including break times.
 */
export const getSmsSettings = async (): Promise<SmsSettings | null> => {
    try {
        const { data, error } = await supabase
            .from("sms_settings")
            .select("*")
            .limit(1);

        if (error) {
            log.error(`Error fetching SMS settings: ${error.message}`);
            return null;
        }

        return (data && data.length > 0) ? data[0] as SmsSettings : null;
    } catch (error) {
        log.error("Unexpected error in getSmsSettings");
        return null;
    }
};
