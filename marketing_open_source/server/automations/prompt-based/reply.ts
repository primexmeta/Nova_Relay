import Anthropic from "@anthropic-ai/sdk";
import { env, log } from "../../config";
import { insertAiInteractionLog } from "../../data";
import { costFor, recordAiUsage } from "../lib/aiUsage";
import type { PromptAutomationConfig } from "./config";
import { GOVERNANCE_FRAMEWORK, buildBusinessPrompt, buildSummaryBlock } from "./prompt";

export interface ChatTurn {
    fromMe: boolean;
    body: string;
}

export interface GenerateReplyInput {
    config: PromptAutomationConfig;
    history: ChatTurn[];
    incoming: string;
    summary: string | null;
    /** set for live replies; previews are not written to ai_interaction_log */
    contactIdentifier?: string;
}

export interface GeneratedReply {
    text: string | null;
    systemPrompt: string;
    error?: string;
}

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey }));

const toMessages = (history: ChatTurn[], incoming: string): Anthropic.MessageParam[] => {
    const messages: Anthropic.MessageParam[] = history
        .filter((m) => m.body?.trim())
        .map((m) => ({ role: m.fromMe ? "assistant" : "user", content: m.body }));
    const last = messages[messages.length - 1];
    if (!(last?.role === "user" && last.content === incoming)) messages.push({ role: "user", content: incoming });
    // The API requires the first turn to be the customer's.
    while (messages[0]?.role === "assistant") messages.shift();
    return messages;
};

/** One Claude call for the Prompt-based automation (live replies and dashboard preview). */
export const generateReply = async (input: GenerateReplyInput): Promise<GeneratedReply> => {
    const businessPrompt = buildBusinessPrompt(input.config);
    // Stable part first (governance + business config) so it is prompt-cached;
    // the per-contact summary goes after the cache breakpoint.
    const system: Anthropic.TextBlockParam[] = [
        { type: "text", text: `${GOVERNANCE_FRAMEWORK}\n\n${businessPrompt}`, cache_control: { type: "ephemeral" } },
    ];
    if (input.summary) system.push({ type: "text", text: buildSummaryBlock(input.summary) });
    const systemPrompt = system.map((b) => b.text).join("\n\n");

    if (!env.anthropicApiKey) {
        log.error("ANTHROPIC_API_KEY not set — cannot generate AI reply");
        return { text: null, systemPrompt, error: "ANTHROPIC_API_KEY is not set in the worker .env" };
    }

    const messages = toMessages(input.history, input.incoming);
    const started = Date.now();
    const logBase = {
        platform: "whatsapp" as const,
        contact_identifier: input.contactIdentifier ?? "",
        model: env.anthropicModel,
        final_prompt: JSON.stringify({ system: systemPrompt, messages }, null, 2),
        system_prompt: systemPrompt,
        user_input: input.incoming,
        request_messages: messages,
    };

    try {
        const response = await getClient().messages.create({
            model: env.anthropicModel,
            max_tokens: 16000,
            // chat replies: low effort keeps latency and cost down
            output_config: { effort: "low" },
            system,
            messages,
        });
        const text = response.stop_reason === "refusal"
            ? null
            : response.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim() || null;

        const usage = { input_tokens: response.usage.input_tokens, output_tokens: response.usage.output_tokens };
        if (input.contactIdentifier) {
            await insertAiInteractionLog({
                ...logBase,
                status: "success",
                response_text: text,
                raw_response: JSON.parse(JSON.stringify(response)),
                latency_ms: Date.now() - started,
                feature: "ai_reply",
                ...usage,
                cost_usd: costFor(env.anthropicModel, usage.input_tokens, usage.output_tokens),
            });
        } else {
            // dashboard preview chat: no contact, but the tokens are real and billed
            recordAiUsage({ feature: "ai_reply_preview", model: env.anthropicModel, usage, startedAt: started });
        }
        return { text, systemPrompt, error: text ? undefined : `No reply generated (stop_reason: ${response.stop_reason})` };
    } catch (error) {
        const message = error instanceof Anthropic.APIError
            ? `Claude API error ${error.status}: ${error.message}`
            : error instanceof Error ? error.message : String(error);
        if (input.contactIdentifier) {
            await insertAiInteractionLog({ ...logBase, status: "error", error_message: message, latency_ms: Date.now() - started });
        }
        log.error(message);
        return { text: null, systemPrompt, error: message };
    }
};
