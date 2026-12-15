import { db } from "../../../config";
import { log } from "../../../config";

export interface AutomationSettings {
    id: string;
    platform: "whatsapp";
    ai_enabled: boolean;
    conditional_enabled: boolean;
    ai_reply_delay_seconds: number;
    created_at: string;
    updated_at: string;
}

export const getAutomationSettings = async (
    platform: "whatsapp"
): Promise<AutomationSettings | null> => {
    try {
        const { data, error } = await db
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
    platform: "whatsapp",
    payload: Partial<Pick<AutomationSettings, "ai_enabled" | "conditional_enabled" | "ai_reply_delay_seconds">>
): Promise<boolean> => {
    try {
        // upsert: the row may not exist yet (F2)
        const { error } = await db
            .from("automation_settings")
            .upsert({ ...payload, platform, updated_at: new Date().toISOString() }, { onConflict: "platform" });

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
