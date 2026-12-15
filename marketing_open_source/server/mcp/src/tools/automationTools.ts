import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    getAutomationSettings,
    upsertAutomationSettings,
    getAiPromptConfig,
    upsertAiPromptConfig,
    getConditionalFlows,
    upsertConditionalFlow,
    deleteConditionalFlow,
} from "../../../data";
import { run } from "../helpers";

const platform = z.enum(["whatsapp"]);

const flowStep = z.object({
    id: z.string(),
    message: z.string(),
    options: z
        .array(
            z.object({
                match: z.array(z.string()),
                next_step: z.string().nullable(),
            })
        )
        .default([]),
    fallback_step: z.string().nullable().default(null),
});

/**
 * Automation MCP tools — read/write the AI auto-reply automation config across
 * channels: feature toggles, prompt config, and conditional flows.
 */
export const registerAutomationTools = (server: McpServer): void => {
    server.registerTool(
        "automation_get_settings",
        {
            title: "Get automation settings",
            description: "Get automation feature flags + AI reply delay for a channel.",
            inputSchema: { platform },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform: p }) => run(() => getAutomationSettings(p))
    );

    server.registerTool(
        "automation_update_settings",
        {
            title: "Update automation settings",
            description: "Toggle AI / conditional automation and set the AI reply delay for a channel.",
            inputSchema: {
                platform,
                ai_enabled: z.boolean().optional(),
                conditional_enabled: z.boolean().optional(),
                ai_reply_delay_seconds: z.number().int().nonnegative().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ platform: p, ...payload }) =>
            run(async () => ({ platform: p, updated: await upsertAutomationSettings(p, payload) }))
    );

    server.registerTool(
        "automation_get_prompt_config",
        {
            title: "Get AI prompt config",
            description: "Get the AI prompt configuration (general prompt, tone, topics, fallback) for a channel.",
            inputSchema: { platform },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform: p }) => run(() => getAiPromptConfig(p))
    );

    server.registerTool(
        "automation_update_prompt_config",
        {
            title: "Update AI prompt config",
            description: "Update the AI prompt configuration for a channel (only provided fields change).",
            inputSchema: {
                platform,
                general_prompt: z.string().optional(),
                allowed_topics: z.array(z.string()).optional(),
                restricted_topics: z.array(z.string()).optional(),
                fallback_message: z.string().optional(),
                fallback_mode: z.enum(["reply", "silent"]).optional(),
                tone: z.enum(["friendly", "professional", "salesy", "formal"]).optional(),
                response_length: z.enum(["short", "medium", "detailed"]).optional(),
                formatting_rules: z.record(z.string(), z.any()).optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ platform: p, ...payload }) =>
            run(async () => ({ platform: p, updated: await upsertAiPromptConfig(p, payload) }))
    );

    server.registerTool(
        "automation_list_flows",
        {
            title: "List conditional flows",
            description: "List the conditional auto-reply flows for a channel.",
            inputSchema: { platform },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform: p }) => run(() => getConditionalFlows(p))
    );

    server.registerTool(
        "automation_upsert_flow",
        {
            title: "Create / update conditional flow",
            description: "Create a new conditional flow, or update an existing one when `id` is provided.",
            inputSchema: {
                platform,
                id: z.string().optional(),
                name: z.string().optional(),
                description: z.string().nullable().optional(),
                is_active: z.boolean().optional(),
                trigger_keywords: z.array(z.string()).optional(),
                steps: z.array(flowStep).optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ platform: p, ...payload }) => run(() => upsertConditionalFlow(p, payload as any))
    );

    server.registerTool(
        "automation_delete_flow",
        {
            title: "Delete conditional flow",
            description: "Delete a conditional flow by ID.",
            inputSchema: { id: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ id }) => run(async () => ({ id, deleted: await deleteConditionalFlow(id) }))
    );
};
