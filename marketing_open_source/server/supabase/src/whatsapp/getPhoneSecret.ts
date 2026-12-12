import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Get phone secret from WhatsApp API settings
 * @returns Phone secret string or null
 */
export const getPhoneSecret = async (): Promise<string | null> => {
    try {
        const { data, error } = await supabase
            .from("whatsapp_api_settings")
            .select("phone_secret")
            .limit(1);

        if (error) {
            log.error("Error fetching phone secret");
            return null;
        }

        return data?.[0]?.phone_secret || null;
    } catch (error) {
        log.error("Unexpected error in getPhoneSecret");
        return null;
    }
};
