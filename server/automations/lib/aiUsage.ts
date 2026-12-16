import { insertAiInteractionLog } from "../../data";

// USD per million tokens, Anthropic first-party rates. One place to edit when a price changes.
// Unknown models cost null (not 0) so a missing rate is visible instead of looking free.
export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
    "claude-fable-5-2": { input: 8, output: 40 },
    "claude-fable-5-1": { input: 10, output: 50 },
    "claude-fable-5": { input: 10, output: 50 },
    "claude-opus-5-5": { input: 4, output: 20 },
    "claude-opus-5": { input: 5, output: 25 },
    "claude-opus-4-8": { input: 5, output: 25 },
    "claude-opus-4-7": { input: 5, output: 25 },
    "claude-opus-4-6": { input: 5, output: 25 },
    "claude-sonnet-5-5": { input: 2, output: 10 },
    "claude-sonnet-5": { input: 2, output: 10 },
    "claude-sonnet-4-6": { input: 3, output: 15 },
    "claude-haiku-5-5": { input: 0.1, output: 0.5 },
    "claude-haiku-4-5": { input: 1, output: 5 },
};

export const costFor = (model: string, inputTokens: number, outputTokens: number): number | null => {
    const p = MODEL_PRICING[model];
    if (!p) return null;
    return Math.round(((inputTokens / 1_000_000) * p.input + (outputTokens / 1_000_000) * p.output) * 1_000_000) / 1_000_000;
};

type Usage = { input_tokens?: number | null; output_tokens?: number | null } | null | undefined;

/**
 * Records one Claude call in ai_interaction_log with its tokens and cost. Never throws and never
 * blocks the caller -- usage logging must not be able to break the feature it measures.
 *
 * `feature` names what made the call (lead_capture, conversation_tags, ...), `contact` is the chat
 * it was about when there is one, so cost can be broken down per feature and per contact.
 */
export const recordAiUsage = (args: {
    feature: string;
    model: string;
    usage: Usage;
    contact?: string | null;
    platform?: "whatsapp";
    userInput?: string | null;
    responseText?: string | null;
    status?: "success" | "error";
    errorMessage?: string | null;
    startedAt?: number;
}): void => {
    const inputTokens = args.usage?.input_tokens ?? 0;
    const outputTokens = args.usage?.output_tokens ?? 0;
    void insertAiInteractionLog({
        platform: args.platform ?? "whatsapp",
        contact_identifier: args.contact || args.feature,
        model: args.model,
        status: args.status ?? "success",
        feature: args.feature,
        user_input: args.userInput ?? null,
        response_text: args.responseText ?? null,
        error_message: args.errorMessage ?? null,
        latency_ms: args.startedAt ? Date.now() - args.startedAt : null,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        cost_usd: costFor(args.model, inputTokens, outputTokens),
    });
};
