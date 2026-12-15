import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import { getSendingSettings, updateSendingSettings, getLogGroups, setLogGroups } from "../../../data/src/settings/settings";
import { connectWhatsApp, disconnectWhatsAppSession } from "../../../data/src/whatsapp/session";

/**
 * WhatsApp session and settings tools: connect, disconnect, send limits and log groups (T4, T5, T96-T99).
 * Never exposes the API key, webhook URL or password, or "forget the WhatsApp login" (D11).
 */
export const registerSettingsTools = (server: McpServer): void => {
    defineTool(server, {
        name: "wa_connect",
        title: "Connect WhatsApp",
        description: "Start the WhatsApp session. With a saved login it reconnects; otherwise a QR code waits on the dashboard's Connect page. Answers at once.",
        scope: "write",
        inputSchema: {},
        handler: () => connectWhatsApp(),
    });

    defineTool(server, {
        name: "wa_disconnect",
        title: "Disconnect WhatsApp",
        description: "Log the WhatsApp session out. The saved login is kept, so wa_connect brings it back without a QR scan. Sending stops until then.",
        scope: "admin",
        inputSchema: {},
        handler: () => disconnectWhatsAppSession({ forgetLogin: false }),
    });

    const campaignShape = z
        .object({
            message_count: z.number().int().min(1).max(100000).optional(),
            time_frame_minutes: z.number().int().min(1).max(10080).optional(),
            break_min_minutes: z.number().int().min(0).optional(),
            break_max_minutes: z.number().int().min(0).optional(),
        })
        .strict();

    defineTool(server, {
        name: "wa_get_sending_settings",
        title: "Get sending settings",
        description:
            "Send limits: campaigns (message_count per time_frame_minutes, then a random break) and API/automation sends (the same plus a random cooldown in seconds between messages).",
        scope: "read",
        inputSchema: {},
        handler: () => getSendingSettings(),
    });

    defineTool(server, {
        name: "wa_update_sending_settings",
        title: "Update sending settings",
        description: "Change campaign and/or API send limits, breaks and cooldowns. Fields left out keep their value. Returns the saved settings.",
        scope: "admin",
        inputSchema: {
            campaign: campaignShape.optional(),
            api: campaignShape
                .extend({
                    cooldown_min_seconds: z.number().int().min(0).optional(),
                    cooldown_max_seconds: z.number().int().min(0).optional(),
                })
                .strict()
                .optional(),
        },
        handler: ({ campaign, api }) => updateSendingSettings({ campaign, api }),
    });

    defineTool(server, {
        name: "wa_get_log_groups",
        title: "Get log groups",
        description: "The WhatsApp groups that get a notice when a campaign message fails (campaign_logs) or an API or group send fails (api_logs).",
        scope: "read",
        inputSchema: {},
        handler: () => getLogGroups(),
    });

    defineTool(server, {
        name: "wa_set_log_groups",
        title: "Set log groups",
        description: "Set the campaign and/or API log groups (group ids like 1203…@g.us, see wa_list_chats). An empty list turns those notices off.",
        scope: "admin",
        inputSchema: {
            campaign_logs: z.array(z.string()).max(20).optional(),
            api_logs: z.array(z.string()).max(20).optional(),
        },
        handler: ({ campaign_logs, api_logs }) => setLogGroups({ campaign_logs, api_logs }),
    });
};
