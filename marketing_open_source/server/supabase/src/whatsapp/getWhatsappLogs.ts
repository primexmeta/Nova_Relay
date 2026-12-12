import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface WhatsappLogs {
    campaign_logs: string | null;
    api_logs: string | null;
}

/**
 * Gets the campaign_logs and api_logs from whatsapp_settings
 * @returns The log values or null if not found
 */
export const getWhatsappLogs = async (): Promise<WhatsappLogs | null> => {
    try {
        const { data, error } = await supabase
            .from("whatsapp_settings")
            .select("campaign_logs, api_logs")
            .limit(1);

        if (error) {
            log.error(`Error fetching whatsapp logs: ${error.message}`);
            return null;
        }

        return (data && data.length > 0) ? (data[0] ?? null) : null;
    } catch (error) {
        log.error(`Unexpected error in getWhatsappLogs: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};
