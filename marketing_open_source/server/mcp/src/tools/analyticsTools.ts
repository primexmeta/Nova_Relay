import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    getInboxStats,
    getStats,
    getSmsStats,
    getEmailCampaignPendingCount,
    getAutoReplyLogs,
    getWhatsappLogs,
    getAutomationSettings,
} from "../../../supabase";
import { run } from "../helpers";

/**
 * Analytics MCP tools — cross-channel rate-limit/stats, auto-reply logs,
 * automation settings and WhatsApp logging config. Read-only.
 */
export const registerAnalyticsTools = (server: McpServer): void => {
    server.registerTool(
        "analytics_whatsapp_inbox_limit",
        {
            title: "WhatsApp inbox limit status",
            description: "Whether the WhatsApp inbox (outbox) sending limit is currently exceeded.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(async () => ({ isLimitExceeded: await getInboxStats() }))
    );

    server.registerTool(
        "analytics_whatsapp_limit",
        {
            title: "WhatsApp updates limit status",
            description: "Whether the WhatsApp campaign updates limit is currently exceeded.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(async () => ({ isLimitExceeded: await getStats() }))
    );

    server.registerTool(
        "analytics_sms_limit",
        {
            title: "SMS limit status",
            description: "Whether the SMS sending limit is currently exceeded.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(async () => ({ isLimitExceeded: await getSmsStats() }))
    );

    server.registerTool(
        "analytics_email_campaign_pending",
        {
            title: "Email campaign pending count",
            description: "Number of pending emails remaining for a campaign.",
            inputSchema: { campaignId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ campaignId }) =>
            run(async () => ({ campaignId, pending: await getEmailCampaignPendingCount(campaignId) }))
    );

    server.registerTool(
        "analytics_auto_reply_logs",
        {
            title: "Auto-reply logs",
            description: "Recent AI/flow auto-reply log entries for a channel, optionally filtered by contact.",
            inputSchema: {
                platform: z.enum(["whatsapp", "email"]),
                contactIdentifier: z.string().optional(),
                limit: z.number().int().positive().max(200).optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform, contactIdentifier, limit }) =>
            run(() => getAutoReplyLogs(platform, contactIdentifier, limit))
    );

    server.registerTool(
        "analytics_whatsapp_logs_config",
        {
            title: "WhatsApp logging config",
            description: "The configured WhatsApp api_logs groups used for failure notifications.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getWhatsappLogs())
    );

    server.registerTool(
        "analytics_automation_settings",
        {
            title: "Automation settings",
            description: "Current automation settings (AI / conditional flows enabled, delays) for a channel.",
            inputSchema: { platform: z.enum(["whatsapp", "email"]) },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform }) => run(() => getAutomationSettings(platform))
    );
};
