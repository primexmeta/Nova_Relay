import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env, log } from "../../config";
import { insertAiInteractionLog } from "../../data";
import { costFor } from "../lib/aiUsage";
import { lowEffort } from "../lib/aiCall";
import { getAi } from "../../../lib/ai/config";



// The flow the builder produces: a keyword-triggered conversation, one step per message,
// each step branching by keyword to another step (or ending), with a fallback.
const stepSchema = z.object({
    id: z.string().regex(/^[A-Za-z0-9_-]{1,40}$/),
    message: z.string().trim().min(1).max(1024),
    options: z.array(z.object({ match: z.array(z.string().trim().min(1)).min(1), next_step: z.string().nullable() })).max(10).default([]),
    fallback_step: z.string().nullable().default(null),
});

export const proposalSchema = z
    .object({
        name: z.string().trim().min(1).max(80),
        trigger_keywords: z.array(z.string().trim().min(1)).min(1).max(20),
        steps: z.array(stepSchema).min(1).max(30),
        summary: z.string().trim().min(1).max(400),
    })
    .superRefine((flow, ctx) => {
        const ids = new Set(flow.steps.map((s) => s.id));
        if (ids.size !== flow.steps.length) ctx.addIssue({ code: "custom", message: "step ids must be unique" });
        for (const step of flow.steps) {
            const refs = [...step.options.map((o) => o.next_step), step.fallback_step].filter((r): r is string => !!r);
            for (const ref of refs) if (!ids.has(ref)) ctx.addIssue({ code: "custom", message: `step "${step.id}" points to missing step "${ref}"` });
        }
    });

export type FlowProposal = z.infer<typeof proposalSchema>;

const PROPOSE_TOOL: Anthropic.Tool = {
    name: "propose_flow",
    description: "Propose the complete conversation flow: name, trigger keywords and every step. Always the whole flow.",
    input_schema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "trigger_keywords", "steps", "summary"],
        properties: {
            name: { type: "string", maxLength: 80 },
            trigger_keywords: { type: "array", items: { type: "string" }, minItems: 1, description: "Words that start this flow when a customer sends them." },
            steps: {
                type: "array",
                minItems: 1,
                maxItems: 30,
                items: {
                    type: "object",
                    additionalProperties: false,
                    required: ["id", "message", "options", "fallback_step"],
                    properties: {
                        id: { type: "string", description: "Short id: letters, digits, - or _. The first step is the one triggered by the keyword." },
                        message: { type: "string", maxLength: 1024, description: "The text sent to the customer at this step." },
                        options: {
                            type: "array",
                            maxItems: 10,
                            items: {
                                type: "object",
                                additionalProperties: false,
                                required: ["match", "next_step"],
                                properties: {
                                    match: { type: "array", minItems: 1, items: { type: "string" }, description: "Keywords in the customer's reply that choose this branch." },
                                    next_step: { type: ["string", "null"], description: "Step id to continue at, or null to end the flow." },
                                },
                            },
                        },
                        fallback_step: { type: ["string", "null"], description: "Step to go to when no option matches, or null to end." },
                    },
                },
            },
            summary: { type: "string", maxLength: 400, description: "One or two plain sentences about what you built." },
        },
    },
};

const SYSTEM = `You design WhatsApp conversation flows for a small business. Call propose_flow with the whole flow; never reply in prose.

A flow is started by a trigger keyword. Its first step sends a message. Each step may offer options: when the customer's reply contains one of an option's match keywords, the flow moves to that option's next_step (or ends if next_step is null). fallback_step handles replies that match nothing. Keep flows short; every step id referenced must exist in steps. Write the actual customer-facing message copy, warm and specific.`;


export type BuilderResult =
    | { ok: true; proposal: FlowProposal; inputTokens: number; outputTokens: number; costUsd: number }
    | { ok: false; error: string; inputTokens: number; outputTokens: number; costUsd: number };

/** One call with the fast model from the AI page; the result is validated before it is returned. Usage is logged either way. */
export const generateFlow = async (prompt: string, currentFlow?: unknown): Promise<BuilderResult> => {
    const ai = await getAi();
    if (!ai) return { ok: false, error: "Add an Anthropic API key on the AI page to use the AI builder", inputTokens: 0, outputTokens: 0, costUsd: 0 };
    const model = ai.fastModel;

    const userContent = currentFlow
        ? `${prompt}\n\nThe flow as it is now (change only what I ask, keep the rest):\n${JSON.stringify(currentFlow)}`
        : prompt;

    const started = Date.now();
    let inputTokens = 0;
    let outputTokens = 0;
    try {
        // no forced tool_choice or thinking setting: the newest models reject both (see lib/aiCall.ts)
        const response = await ai.client.messages.create({
            model,
            max_tokens: 16000,
            ...lowEffort(model),
            system: SYSTEM,
            messages: [{ role: "user", content: userContent }],
            tools: [PROPOSE_TOOL],
            tool_choice: { type: "auto" },
        });
        inputTokens = response.usage.input_tokens;
        outputTokens = response.usage.output_tokens;
        const costUsd = (costFor(model, inputTokens, outputTokens) ?? 0);

        const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
        const parsed = call ? proposalSchema.safeParse(call.input) : null;
        const ok = !!parsed?.success;
        const error = !call ? "No flow was returned" : parsed && !parsed.success ? parsed.error.issues.map((i) => i.message).join("; ") : null;

        await insertAiInteractionLog({
            platform: "whatsapp",
            contact_identifier: "ai_builder",
            model: model,
            status: ok ? "success" : "error",
            feature: "ai_builder",
            user_input: prompt,
            response_text: ok ? parsed!.data.summary : null,
            raw_response: call?.input ?? null,
            error_message: error,
            latency_ms: Date.now() - started,
            input_tokens: inputTokens,
            output_tokens: outputTokens,
            cost_usd: costUsd,
        });

        if (!ok || !parsed?.success) return { ok: false, error: error ?? "Invalid flow", inputTokens, outputTokens, costUsd };
        return { ok: true, proposal: parsed.data, inputTokens, outputTokens, costUsd };
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        log.error(`[AiBuilder] generation failed: ${message}`);
        return { ok: false, error: message, inputTokens, outputTokens, costUsd: (costFor(model, inputTokens, outputTokens) ?? 0) };
    }
};
