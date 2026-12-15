import { db } from "../../../config";
import { log } from "../../../config";

export interface AiPromptConfig {
    id: string;
    platform: "whatsapp";
    general_prompt: string;
    allowed_topics: string[];
    restricted_topics: string[];
    fallback_message: string;
    fallback_mode: "reply" | "silent";
    tone: "friendly" | "professional" | "salesy" | "formal";
    response_length: "short" | "medium" | "detailed";
    formatting_rules: Record<string, unknown>;
    created_at: string;
    updated_at: string;
}

export const getAiPromptConfig = async (
    platform: "whatsapp"
): Promise<AiPromptConfig | null> => {
    try {
        const { data, error } = await db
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
    platform: "whatsapp",
    payload: Partial<Omit<AiPromptConfig, "id" | "platform" | "created_at" | "updated_at">>
): Promise<boolean> => {
    try {
        // upsert: the row may not exist yet (F2)
        const { error } = await db
            .from("ai_prompt_config")
            .upsert({ ...payload, platform, updated_at: new Date().toISOString() }, { onConflict: "platform" });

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
