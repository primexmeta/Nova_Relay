import type { AiTool } from "../../../lib/ai/providers";
import { callAiTool } from "../lib/aiCall";
import { log } from "../../config";
import type { Intent, Sentiment } from "../../data";
import { loadPromptAutomation } from "../prompt-based";
import type { ConversationTagsConfig } from "./config";

const TAG_TOOL: AiTool = {
    name: "record_tags",
    description: "Classify this one incoming WhatsApp message.",
    input_schema: {
        type: "object",
        properties: {
            sentiment: { type: "string", enum: ["positive", "neutral", "negative"] },
            intent: { type: "string", enum: ["sales", "support", "complaint", "other"] },
        },
        required: ["sentiment", "intent"],
    },
};

const SENTIMENTS: readonly Sentiment[] = ["positive", "neutral", "negative"];
const INTENTS: readonly Intent[] = ["sales", "support", "complaint", "other"];

export interface Classification {
    sentiment: Sentiment;
    intent: Intent;
}

/** Same business profile source as Lead Capture — whatever Prompt-based automation already has filled in. */
const businessProfile = async (): Promise<string> => {
    const { config } = await loadPromptAutomation();
    return [
        config.business_name && `Business: ${config.business_name}${config.business_type ? ` (${config.business_type})` : ""}`,
        config.system_prompt,
    ].filter(Boolean).join("\n\n");
};

/** One Claude call per inbound message. Never throws -- runs silently, must not affect the reply path. */
export const classifyMessage = async (config: ConversationTagsConfig, message: string, contact?: string): Promise<Classification | null> => {
    if (!message.trim()) return null;
    try {
        const profile = await businessProfile();
        const system = [
            "You read one incoming WhatsApp message and classify its sentiment and intent. Call record_tags.",
            profile || "No business profile is configured yet -- judge from the message alone.",
            config.business_context ? `Additional notes: ${config.business_context}` : "",
        ].filter(Boolean).join("\n\n");

        const toolUse = await callAiTool({ feature: "conversation_tags", system: system, message, tool: TAG_TOOL, contact });
        if (!toolUse) return null;
        const input = (toolUse.input ?? {}) as Partial<Record<keyof Classification, unknown>>;
        // the table only accepts these values: anything else would fail the insert, so drop it here
        if (!SENTIMENTS.includes(input.sentiment as Sentiment) || !INTENTS.includes(input.intent as Intent)) return null;
        return { sentiment: input.sentiment as Sentiment, intent: input.intent as Intent };
    } catch (err) {
        log.error(`[ConversationTags] classification failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
