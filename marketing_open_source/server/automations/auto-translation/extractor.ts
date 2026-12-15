import type { AiTool } from "../../../lib/ai/providers";
import { callAiTool } from "../lib/aiCall";
import { log } from "../../config";

const TRANSLATE_TOOL: AiTool = {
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
    if (!message.trim()) return null;
    try {
        const toolUse = await callAiTool({ feature: "auto_translation", system: `You translate one incoming WhatsApp message. Target language: ${targetLanguage}. Call translate_message.`, message, tool: TRANSLATE_TOOL, contact });
        if (!toolUse) return null;
        const input = toolUse.input as { already_in_target_language: boolean; translated_text: string };
        if (input.already_in_target_language || !input.translated_text.trim()) return null;
        return { translated_text: input.translated_text };
    } catch (err) {
        log.error(`[AutoTranslation] translation failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
