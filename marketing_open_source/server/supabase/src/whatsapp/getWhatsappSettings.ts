import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface WhatsappSettings {
    id: string;
    message_count: number;
    time_frame_minutes: number;
    break_min_minutes: number;
    break_max_minutes: number;
    created_at: string;
    updated_at: string;
}

/**
 * Get WhatsApp settings including break times
 * @returns WhatsApp settings or null
 */
export const getWhatsappSettings = async (): Promise<WhatsappSettings | null> => {
    try {
        const { data, error } = await supabase
            .from("whatsapp_settings")
            .select("*")
            .limit(1);

        if (error) {
            log.error("Error fetching WhatsApp settings");
            return null;
        }

        return (data && data.length > 0) ? data[0] : null;
    } catch (error) {
        log.error("Unexpected error in getWhatsappSettings");
        return null;
    }
};
