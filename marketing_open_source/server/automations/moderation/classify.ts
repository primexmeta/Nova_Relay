import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../lib/aiUsage";
import { lowEffort } from "../lib/aiCall";
import { getAi } from "../../../lib/ai/config";
import { env, log } from "../../config";
import type { AiCategory } from "./config";

export interface AiVerdict {
    flagged: boolean;
    category: AiCategory | null;
    reason: string;
}

const CATEGORY_HINT: Record<AiCategory, string> = {
    hate: "hate speech or slurs against a group (religion, caste, race, gender, nationality, etc.)",
    violence: "glorifying or encouraging violence",
    threats: "threats to hurt or kill someone",
    harassment: "targeted insults, bullying or abuse of a person",
    sexual: "sexual or explicit content",
    self_harm: "encouraging self-harm or suicide",
};


const SYSTEM = `You moderate messages in WhatsApp community groups (often Hindi, English, Hinglish or other Indian languages).
Flag a message only when it clearly contains one of the listed categories. Jokes, mild slang, criticism, news and normal disagreement are NOT violations.
Return the category that fits best, and a short reason in English (max 15 words).`;

/** Asks Claude whether a group message breaks the selected categories. Returns null when AI isn't available. */
export const classifyMessage = async (text: string, categories: AiCategory[], contact?: string): Promise<AiVerdict | null> => {
    if (categories.length === 0 || !text.trim()) return null;
    const ai = await getAi();
    if (!ai) return null;
    const model = ai.mainModel;
    try {
        const startedAt = Date.now();
        const response = await ai.client.messages.create({
            model,
            max_tokens: 2000,
            output_config: {
                ...lowEffort(model).output_config,
                format: {
                    type: "json_schema",
                    schema: {
                        type: "object",
                        properties: {
                            flagged: { type: "boolean" },
                            category: { type: ["string", "null"], enum: [...categories, null] },
                            reason: { type: "string" },
                        },
                        required: ["flagged", "category", "reason"],
                        additionalProperties: false,
                    },
                },
            },
            system: `${SYSTEM}\n\nCategories to flag:\n${categories.map((c) => `- ${c}: ${CATEGORY_HINT[c]}`).join("\n")}`,
            messages: [{ role: "user", content: `Message:\n"""${text.slice(0, 2000)}"""` }],
        });
        recordAiUsage({ feature: "moderation", model, usage: response.usage, contact, startedAt });
        if (response.stop_reason === "refusal") return { flagged: true, category: null, reason: "Model declined to process this message" };
        const raw = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
        const v = JSON.parse(raw) as AiVerdict;
        return { flagged: !!v.flagged, category: v.category && categories.includes(v.category) ? v.category : null, reason: String(v.reason ?? "") };
    } catch (error) {
        const msg = error instanceof Anthropic.APIError ? `Claude API error ${error.status}: ${error.message}` : error instanceof Error ? error.message : String(error);
        log.error(`[Moderation] AI check failed: ${msg}`);
        return null;
    }
};
