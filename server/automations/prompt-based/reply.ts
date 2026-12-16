import { env, log } from "../../config";
import { insertAiInteractionLog } from "../../data";
import { costFor, recordAiUsage } from "../lib/aiUsage";
import { getAiFor } from "../../../lib/ai/config";
import { explainError } from "../../../lib/ai/providers";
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
    /** true when no AI provider/model is set up at all (not a one-off failure) */
    notConfigured?: boolean;
}


type Turn = { role: "user" | "assistant"; content: string };

const toMessages = (history: ChatTurn[], incoming: string): Turn[] => {
    const messages: Turn[] = history
        .filter((m) => m.body?.trim())
        .map((m): Turn => ({ role: m.fromMe ? "assistant" : "user", content: m.body }));
    const last = messages[messages.length - 1];
    if (!(last?.role === "user" && last.content === incoming)) messages.push({ role: "user", content: incoming });
    // The API requires the first turn to be the customer's.
    while (messages[0]?.role === "assistant") messages.shift();
    return messages;
};

/** One AI call for the Prompt-based automation (live replies and dashboard preview). */
export const generateReply = async (input: GenerateReplyInput): Promise<GeneratedReply> => {
    const businessPrompt = buildBusinessPrompt(input.config);
    // Stable part first (governance + business config) so it is prompt-cached;
    // the per-contact summary goes after the cache breakpoint.
    const system: { text: string; cache?: boolean }[] = [{ text: `${GOVERNANCE_FRAMEWORK}\n\n${businessPrompt}`, cache: true }];
    if (input.summary) system.push({ text: buildSummaryBlock(input.summary) });
    const systemPrompt = system.map((b) => b.text).join("\n\n");

    const ai = await getAiFor("ai_reply");
    if (!ai) {
        log.error("No AI model set — cannot generate AI reply");
        return { text: null, systemPrompt, error: "Connect an AI provider and pick a model on the AI page to turn on AI replies", notConfigured: true };
    }
    const model = ai.model;

    const messages = toMessages(input.history, input.incoming);
    const started = Date.now();
    const logBase = {
        platform: "whatsapp" as const,
        contact_identifier: input.contactIdentifier ?? "",
        model,
        final_prompt: JSON.stringify({ system: systemPrompt, messages }, null, 2),
        system_prompt: systemPrompt,
        user_input: input.incoming,
        request_messages: messages,
    };

    try {
        const response = await ai.provider.chat({
            model,
            maxTokens: 16000,
            // chat replies: low effort keeps latency and cost down (on models that take an effort setting)
            effort: "low",
            system,
            messages,
        });
        const text = response.refused ? null : response.text || null;
        const usage = response.usage;
        if (input.contactIdentifier) {
            await insertAiInteractionLog({
                ...logBase,
                status: "success",
                response_text: text,
                raw_response: JSON.parse(JSON.stringify(response.raw)),
                latency_ms: Date.now() - started,
                feature: "ai_reply",
                ...usage,
                cost_usd: costFor(model, usage.input_tokens, usage.output_tokens),
            });
        } else {
            // dashboard preview chat: no contact, but the tokens are real and billed
            recordAiUsage({ feature: "ai_reply_preview", model, usage, startedAt: started });
        }
        return { text, systemPrompt, error: text ? undefined : `No reply generated (stop: ${response.stopReason})` };
    } catch (error) {
        const message = explainError(error, ai.connection.name);
        if (input.contactIdentifier) {
            await insertAiInteractionLog({ ...logBase, status: "error", error_message: message, latency_ms: Date.now() - started });
        }
        log.error(message);
        return { text: null, systemPrompt, error: message };
    }
};
