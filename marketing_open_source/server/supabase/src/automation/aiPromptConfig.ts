import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface AiPromptConfig {
    id: string;
    platform: "whatsapp" | "email";
    general_prompt: string;
    allowed_topics: string[];
    restricted_topics: string[];
    fallback_message: string;
    fallback_mode: "reply" | "silent";
    tone: "friendly" | "professional" | "salesy" | "formal";
    response_length: "short" | "medium" | "detailed";
    formatting_rules: Record<string, any>;
    created_at: string;
    updated_at: string;
}

export const getAiPromptConfig = async (
    platform: "whatsapp" | "email"
): Promise<AiPromptConfig | null> => {
    try {
        const { data, error } = await supabase
            .from("ai_prompt_config")
            .select("*")
            .eq("platform", platform)
            .limit(1);

        if (error) {
            log.error(`Error fetching AI prompt config for ${platform}: ${error.message}`);
            return null;
        }
        return (data && data.length > 0) ? data[0] : null;
    } catch (error) {
        log.error(`Unexpected error in getAiPromptConfig: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};

export const upsertAiPromptConfig = async (
    platform: "whatsapp" | "email",
    payload: Partial<Omit<AiPromptConfig, "id" | "platform" | "created_at" | "updated_at">>
): Promise<boolean> => {
    try {
        const { error } = await supabase
            .from("ai_prompt_config")
            .update({ ...payload, updated_at: new Date().toISOString() })
            .eq("platform", platform);

        if (error) {
            log.error(`Error updating AI prompt config: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected error in upsertAiPromptConfig: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
