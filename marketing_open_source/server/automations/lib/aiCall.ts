import type Anthropic from "@anthropic-ai/sdk";
import { getAi } from "../../../lib/ai/config";
import { recordAiUsage } from "./aiUsage";

/**
 * Low effort for quick background calls, on models that take an effort setting. Older models (Claude 3, Haiku 4.5,
 * Sonnet 4.5 and earlier, Opus 4.1 and earlier) reject it, so they get none.
 */
export const lowEffort = (model: string): { output_config?: { effort: "low" } } =>
    /claude-(3|haiku-4|sonnet-4-5|sonnet-4(-0)?(-\d{8})?$|opus-4-1|opus-4(-0)?(-\d{8})?$)/.test(model) ? {} : { output_config: { effort: "low" } };

/**
 * One background AI step that answers by calling `tool` (extraction, tagging, translation). Uses the fast model from
 * the AI page. Written to work on whichever model the owner picks: no forced tool_choice and no thinking setting,
 * because the newest models reject forcing a tool and turning thinking off. Returns the tool's input, or null when
 * AI is not set up or the model answered without the tool. Throws on API errors (callers already catch).
 */
export const callAiTool = async <T = unknown>(o: {
    feature: string;
    system: string;
    message: string;
    tool: Anthropic.Tool;
    contact?: string;
}): Promise<{ input: T } | null> => {
    const ai = await getAi();
    if (!ai) return null;
    const model = ai.fastModel;
    const startedAt = Date.now();
    const response = await ai.client.messages.create({
        model,
        max_tokens: 4000,
        ...lowEffort(model),
        system: `${o.system}\n\nAlways answer by calling the ${o.tool.name} tool exactly once.`,
        messages: [{ role: "user", content: o.message }],
        tools: [o.tool],
        tool_choice: { type: "auto" },
    });
    recordAiUsage({ feature: o.feature, model, usage: response.usage, contact: o.contact, startedAt });
    const use = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === o.tool.name);
    return use ? { input: use.input as T } : null;
};
