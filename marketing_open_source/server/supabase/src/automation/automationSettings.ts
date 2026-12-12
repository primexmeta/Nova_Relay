import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface AutomationSettings {
    id: string;
    platform: "whatsapp" | "email";
    ai_enabled: boolean;
    conditional_enabled: boolean;
    ai_reply_delay_seconds: number;
    created_at: string;
    updated_at: string;
}

export const getAutomationSettings = async (
    platform: "whatsapp" | "email"
): Promise<AutomationSettings | null> => {
    try {
        const { data, error } = await supabase
            .from("automation_settings")
            .select("*")
            .eq("platform", platform)
            .limit(1);

        if (error) {
            log.error(`Error fetching automation settings for ${platform}: ${error.message}`);
            return null;
        }
        return (data && data.length > 0) ? data[0] : null;
    } catch (error) {
        log.error(`Unexpected error in getAutomationSettings: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};

export const upsertAutomationSettings = async (
    platform: "whatsapp" | "email",
    payload: Partial<Pick<AutomationSettings, "ai_enabled" | "conditional_enabled" | "ai_reply_delay_seconds">>
): Promise<boolean> => {
    try {
        const { error } = await supabase
            .from("automation_settings")
            .update({ ...payload, updated_at: new Date().toISOString() })
            .eq("platform", platform);

        if (error) {
            log.error(`Error updating automation settings: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected error in upsertAutomationSettings: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
