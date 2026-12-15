import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../lib/aiUsage";
import { env, log } from "../../config";
import type { Intent, Sentiment } from "../../data";
import { loadPromptAutomation } from "../prompt-based";
import type { ConversationTagsConfig } from "./config";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey }));

const TAG_TOOL: Anthropic.Tool = {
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
    if (!env.anthropicApiKey || !message.trim()) return null;
    try {
        const profile = await businessProfile();
        const system = [
            "You read one incoming WhatsApp message and classify its sentiment and intent. Call record_tags.",
            profile || "No business profile is configured yet -- judge from the message alone.",
            config.business_context ? `Additional notes: ${config.business_context}` : "",
        ].filter(Boolean).join("\n\n");

        const startedAt = Date.now();
        const response = await getClient().messages.create({
            // A fixed, small model rather than env.anthropicModel (the main chat model):
            // this is a one-shot classification on every inbound message, and the forced
            // tool_choice below needs a model that can turn extended thinking off entirely.
            model: "claude-haiku-5-5",
            max_tokens: 100,
            thinking: { type: "disabled" },
            system,
            messages: [{ role: "user", content: message }],
            tools: [TAG_TOOL],
            tool_choice: { type: "tool", name: "record_tags" },
        });
        recordAiUsage({ feature: "conversation_tags", model: "claude-haiku-5-5", usage: response.usage, contact, startedAt });

        const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
        if (!toolUse) return null;
        const input = toolUse.input as Classification;
        if (!input.sentiment || !input.intent) return null;
        return input;
    } catch (err) {
        log.error(`[ConversationTags] classification failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
