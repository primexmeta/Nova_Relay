import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface CooldownAndBreakSettings {
    break_min_minutes: number;
    break_max_minutes: number;
}

/**
 * Get break settings from WhatsApp API settings
 * Returns only the break time fields
 * @returns Break settings or null
 */
export const getCooldownAndBreakSettings = async (): Promise<CooldownAndBreakSettings | null> => {
    try {
        const { data, error } = await supabase
            .from("whatsapp_api_settings")
            .select("break_min_minutes, break_max_minutes")
            .limit(1);

        if (error) {
            log.error("Error fetching break settings");
            return null;
        }

        return (data && data.length > 0) ? (data[0] ?? null) : null;
    } catch (error) {
        log.error("Unexpected error in getCooldownAndBreakSettings");
        return null;
    }
};
