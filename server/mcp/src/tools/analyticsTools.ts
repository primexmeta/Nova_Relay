import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import {
    getApiSendLimit,
    getCampaignSendLimit,
    listAutoReplies,
    listSendingLog,
    listAiInteractions,
    getAiCosts,
    listMcpCalls,
    listSentMessages,
    listQueuedSends,
} from "../../../data/src/logs/logs";
import { getAiSettings, getLogGroups, getSystemBranding } from "../../../data/src/settings/settings";
import { checkForUpdate, getUpdateStatus } from "../../../../lib/update-check";

/**
 * Analytics MCP tools: send limits, automation replies, campaign sending log, AI calls and cost, AI status and the
 * MCP audit log (T141-T143, T145-T148, T175). Read only. analytics_automation_settings (T144) is removed; it
 * duplicated automation_get_settings.
 */

const REPLY_TYPES = [
    "ai", "conditional_flow", "fallback", "opt_out_ack", "handover", "faq", "scheduled",
    "moderation", "automod", "command", "translation", "re_engagement", "digest",
] as const;

const paging = {
    page: z.number().int().min(1).optional().describe("From 1"),
    page_size: z.number().int().min(1).max(200).optional().describe("Default 50"),
};

export const registerAnalyticsTools = (server: McpServer): void => {
    defineTool(server, {
        name: "analytics_get_api_send_limit",
        title: "API send limit",
        description: "REST API and automation messages sent in the current window against the limit (whatsapp_api_settings), and whether it is hit.",
        inputSchema: {},
        handler: () => getApiSendLimit(),
    });

    defineTool(server, {
        name: "analytics_get_campaign_send_limit",
        title: "Campaign send limit",
        description: "Campaign messages sent in the current window against the limit (whatsapp_settings), and whether it is hit.",
        inputSchema: {},
        handler: () => getCampaignSendLimit(),
    });

    const autoReplies = (args: { type?: string; contact?: string; page?: number; page_size?: number }) => listAutoReplies(args);
    defineTool(server, {
        name: "analytics_list_auto_replies",
        title: "Automation replies",
        description: "Automatic replies sent (AI, FAQ, commands, flows, moderation...), newest first. Filter by reply type or contact.",
        inputSchema: {
            type: z.enum(REPLY_TYPES).optional(),
            contact: z.string().optional().describe("The chat id the reply went to"),
            ...paging,
        },
        handler: autoReplies,
    });

    defineTool(server, {
        name: "wa_get_branding",
        title: "Get branding",
        description: "The business name, support email, logo, favicon and colours set on the Settings page (no webhook secrets).",
        inputSchema: {},
        handler: () => getSystemBranding(),
    });

    defineTool(server, {
        name: "wa_check_for_update",
        title: "Check for updates",
        description: "Whether a newer Nova Relay is out on GitHub (main branch): this install's version and commit, the latest one, how many commits behind, and the command to update. Set refresh to ask GitHub now instead of using the last check (the server checks every 6 hours).",
        inputSchema: { refresh: z.boolean().optional().describe("Ask GitHub now") },
        handler: async ({ refresh }) => (refresh ? await checkForUpdate() : getUpdateStatus() ?? (await checkForUpdate())),
    });

    defineTool(server, {
        name: "analytics_list_sent_messages",
        title: "Sent messages log",
        description: "Every message this WhatsApp number sent, newest first, from any source (phone, dashboard inbox, campaigns, the API queue, automations): who to, the text, status and source (campaign, inbox or other).",
        inputSchema: { ...paging },
        handler: (args) => listSentMessages(args),
    });

    defineTool(server, {
        name: "analytics_list_queue",
        title: "Queued sends",
        description: "Messages queued by the API, MCP or the AI assistant and not yet sent (or failed): recipient, text, status and when they go out (execution_time).",
        inputSchema: { ...paging },
        handler: (args) => listQueuedSends(args),
    });

    defineTool(server, {
        name: "analytics_list_sending_log",
        title: "Campaign sending log",
        description: "One row per campaign message (pending, sent, delivered, read, failed), newest first, with the campaign name and contact.",
        inputSchema: {
            campaign_id: z.string().optional(),
            status: z.enum(["pending", "sent", "delivered", "read", "failed"]).optional(),
            ...paging,
        },
        handler: (args) => listSendingLog(args),
    });

    defineTool(server, {
        name: "analytics_list_ai_interactions",
        title: "AI call log",
        description: "Every AI request the app made, newest first: feature, model, status, tokens, cost, latency, input and answer. full: true adds the prompts and raw answer.",
        inputSchema: {
            feature: z.string().optional(),
            status: z.enum(["success", "error"]).optional(),
            contact: z.string().optional(),
            full: z.boolean().optional(),
            ...paging,
        },
        handler: (args) => listAiInteractions(args),
    });

    defineTool(server, {
        name: "analytics_get_ai_costs",
        title: "AI cost summary",
        description: "AI cost in USD and tokens: today, last 7 and 30 days, all time; by feature; top 15 contacts; each of the last 14 days.",
        inputSchema: {},
        handler: () => getAiCosts(),
    });

    defineTool(server, {
        name: "analytics_list_mcp_calls",
        title: "MCP audit log",
        description: "MCP tool calls, newest first: server, tool, outcome, latency, caller kind, OAuth client and argument names and sizes (never the values).",
        inputSchema: {
            server: z.string().optional(),
            tool: z.string().optional(),
            status: z.enum(["success", "error"]).optional(),
            caller_kind: z.enum(["owner", "api_key", "public_key", "oauth"]).optional(),
            client_id: z.string().optional(),
            ...paging,
        },
        handler: (args) => listMcpCalls(args),
    });

    defineTool(server, {
        name: "analytics_get_ai_status",
        title: "AI status",
        description: "Whether AI is set up, the main and fast models and their connections, per-feature overrides and each key's last 4 characters. Never a key.",
        inputSchema: {},
        handler: () => getAiSettings(),
    });

    // ── old names, kept callable for one release ──────────────────────────────────────────────────────────
    defineTool(server, {
        name: "analytics_whatsapp_inbox_limit",
        title: "API send limit",
        description: "Old name of analytics_get_api_send_limit.",
        hidden: true,
        inputSchema: {},
        handler: async () => {
            const r = await getApiSendLimit();
            return r.error !== undefined ? r : { isLimitExceeded: r.data.is_limit_exceeded, ...r.data };
        },
    });

    defineTool(server, {
        name: "analytics_whatsapp_limit",
        title: "Campaign send limit",
        description: "Old name of analytics_get_campaign_send_limit.",
        hidden: true,
        inputSchema: {},
        handler: async () => {
            const r = await getCampaignSendLimit();
            return r.error !== undefined ? r : { isLimitExceeded: r.data.is_limit_exceeded, ...r.data };
        },
    });

    defineTool(server, {
        name: "analytics_auto_reply_logs",
        title: "Automation replies",
        description: "Old name of analytics_list_auto_replies.",
        hidden: true,
        inputSchema: {
            platform: z.enum(["whatsapp"]).optional(),
            contactIdentifier: z.string().optional(),
            limit: z.number().int().positive().max(200).optional(),
        },
        handler: async ({ contactIdentifier, limit }) => {
            const r = await listAutoReplies({ contact: contactIdentifier, page_size: limit ?? 50 });
            return r.error !== undefined ? r : r.data.rows;
        },
    });

    defineTool(server, {
        name: "analytics_whatsapp_logs_config",
        title: "Get log groups",
        description: "Old name of wa_get_log_groups.",
        hidden: true,
        inputSchema: {},
        handler: async () => {
            const r = await getLogGroups();
            return r.error !== undefined ? r : { campaign_logs: r.data.campaign_logs.join(",") || null, api_logs: r.data.api_logs.join(",") || null };
        },
    });
};
