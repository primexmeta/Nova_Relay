import { getAiFor } from "../../../lib/ai/config";
import type { AiFeature } from "../../../lib/ai/features";
import type { AiTool } from "../../../lib/ai/providers";
import { recordAiUsage } from "./aiUsage";

/**
 * One background AI step that answers through `tool` (extraction, tagging, translation), on whichever connection and
 * model the AI page gives this feature. Returns the tool's input, or null when AI is not set up or the model answered
 * without the tool. Throws on provider errors (callers already catch).
 */
export const callAiTool = async <T = unknown>(o: {
    feature: AiFeature;
    system: string;
    message: string;
    tool: AiTool;
    contact?: string;
}): Promise<{ input: T } | null> => {
    const ai = await getAiFor(o.feature);
    if (!ai) return null;
    const startedAt = Date.now();
    const res = await ai.provider.chat({
        model: ai.model,
        system: o.system,
        messages: [{ role: "user", content: o.message }],
        maxTokens: 4000,
        effort: "low",
        tool: o.tool,
    });
    recordAiUsage({ feature: o.feature, model: ai.model, usage: res.usage, contact: o.contact, startedAt });
    return res.toolInput ? { input: res.toolInput as T } : null;
};
