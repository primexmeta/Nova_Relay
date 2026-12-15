import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../lib/aiUsage";
import { env, log } from "../../config";
import type { ExtractedLeadFields } from "../../data";
import { loadPromptAutomation } from "../prompt-based";
import type { LeadCaptureConfig } from "./config";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.anthropicApiKey }));

const EXTRACT_TOOL: Anthropic.Tool = {
    name: "record_lead",
    description: "Decide whether this message is a genuine sales/business inquiry (not support, not chit-chat, not an existing customer asking about an order) and, if so, record whatever lead info it contains.",
    input_schema: {
        type: "object",
        properties: {
            is_buying_signal: { type: "boolean", description: "True only if this message shows real interest in buying/learning about what we sell -- not a support question, complaint, or casual reply." },
            name: { type: "string", description: "The person's name, if they gave one" },
            email: { type: "string", description: "An email address, if mentioned" },
            company: { type: "string", description: "A company or organization name, if mentioned" },
            need: { type: "string", description: "A short phrase describing what they want/need, if clear from this message" },
        },
        required: ["is_buying_signal"],
    },
};

/** Pulls the business description from the Prompt-based automation's config, if it's been filled in there -- that's the one place in the app a business already describes itself for AI purposes. */
const businessProfile = async (): Promise<string> => {
    const { config } = await loadPromptAutomation();
    return [
        config.business_name && `Business: ${config.business_name}${config.business_type ? ` (${config.business_type})` : ""}`,
        config.system_prompt,
        config.knowledge_base,
    ].filter(Boolean).join("\n\n");
};

/**
 * One Claude call per inbound message: is this actually a sales lead, and if so what do we
 * know? Returns null on any failure, or when it isn't a buying signal, or when nothing new
 * was found -- never throws, since this runs silently and must not affect the reply path.
 */
export const extractLeadFields = async (config: LeadCaptureConfig, message: string, contact?: string): Promise<ExtractedLeadFields | null> => {
    if (!env.anthropicApiKey || !message.trim()) return null;
    try {
        const profile = await businessProfile();
        const system = [
            "You read one incoming WhatsApp message to a business and decide if it's a real sales lead. Call record_lead.",
            profile || "No business profile is configured yet -- judge from the message alone and be conservative.",
            config.business_context ? `Additional notes: ${config.business_context}` : "",
        ].filter(Boolean).join("\n\n");

        const startedAt = Date.now();
        const response = await getClient().messages.create({
            // A fixed, small model rather than env.anthropicModel (the main chat model):
            // this is a one-shot classification on every inbound message, and the forced
            // tool_choice below needs a model that can turn extended thinking off entirely.
            model: "claude-haiku-5-5",
            max_tokens: 300,
            thinking: { type: "disabled" },
            system,
            messages: [{ role: "user", content: message }],
            tools: [EXTRACT_TOOL],
            tool_choice: { type: "tool", name: "record_lead" },
        });
        recordAiUsage({ feature: "lead_capture", model: "claude-haiku-5-5", usage: response.usage, contact, startedAt });

        const toolUse = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
        if (!toolUse) return null;
        const input = toolUse.input as ExtractedLeadFields & { is_buying_signal: boolean };
        if (!input.is_buying_signal) return null;
        const { is_buying_signal: _ignored, ...fields } = input;
        const hasAny = Object.values(fields).some((v) => typeof v === "string" && v.trim());
        return hasAny ? fields : null;
    } catch (err) {
        log.error(`[LeadCapture] extraction failed: ${err instanceof Error ? err.message : String(err)}`);
        return null;
    }
};
