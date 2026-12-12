import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../lib/aiUsage";
import { env, log } from "../../config";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey }));

const TRANSLATE_TOOL: Anthropic.Tool = {
    name: "translate_message",
    description: "Decide whether this message is already written in the target language, and if not, translate it.",
    input_schema: {
        type: "object",
        properties: {
            already_in_target_language: { type: "boolean", description: "True if the message is already in the target language (or is just an emoji/number/punctuation with no language to translate)." },
            translated_text: { type: "string", description: "The message translated into the target language, preserving tone and emoji. Empty string if already_in_target_language is true." },
        },
        required: ["already_in_target_language", "translated_text"],
    },
};

export type TranslationResult = { translated_text: string } | null;

/**
 * One Claude call per inbound message: is it already in the target language, and if not,
 * what does it say in that language? Returns null on failure or when no translation is
 * needed -- never throws, since this runs silently alongside the real reply.
 */
export const translateMessage = async (targetLanguage: string, message: string, contact?: string): Promise<TranslationResult> => {
    if (!env.anthropicApiKey || !message.trim()) return null;
    try {
        const startedAt = Date.now();
        const response = await getClient().messages.create({
            // Same fixed small model as every other one-shot classifier in this app -- see
            // lead-capture/extractor.ts for why env.anthropicModel isn't used here.
            model: "claude-haiku-5-5",
            max_tokens: 400,
            thinking: { type: "disabled" },
            system: `You translate one incoming WhatsApp message. Target language: ${targetLanguage}. Call translate_message.`,
            messages: [{ role: "user", content: message }],
            tools: [TRANSLATE_TOOL],
            tool_choice: { type: "tool", name: "translate_message" },
        });
        recordAiUsage({ feature: "auto_translation", model: "claude-haiku-5-5", usage: response.usage, contact, startedAt });

        const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
        if (!toolUse) return null;
        const input = toolUse.input as { already_in_target_language: boolean; translated_text: string };
        if (input.already_in_target_language || !input.translated_text.trim()) return null;
        return { translated_text: input.translated_text };
    } catch (err) {
        log.error(`[AutoTranslation] translation failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
