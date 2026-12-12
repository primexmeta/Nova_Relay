import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { sendSms } from "../../../config";
import {
    getSmsAudiences,
    getSmsSettings,
    getSmsStats,
    upsertSmsContacts,
    updateSmsCampaignToCompleted,
    type SmsContactInput,
} from "../../../supabase";
import { run } from "../helpers";

const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

/**
 * SMS MCP tools — wraps the existing Twilio client and SMS data-layer
 * (audiences, contacts, settings, stats, campaigns).
 */
export const registerSmsTools = (server: McpServer): void => {
    server.registerTool(
        "sms_send",
        {
            title: "Send SMS",
            description: "Send a single SMS via Twilio to an E.164 number. Outward-facing.",
            inputSchema: {
                to: z.string().regex(PHONE_REGEX, "Use E.164 format, e.g. +919876543210"),
                body: z.string().min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ to, body }) =>
            run(async () => {
                const result = await sendSms(to.trim(), body.trim());
                if (!result.success) throw new Error(result.error ?? "Failed to send SMS");
                return { to: to.trim(), sid: result.sid };
            })
    );

    server.registerTool(
        "sms_list_audiences",
        {
            title: "List SMS audiences",
            description: "List all SMS audiences with contact counts.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getSmsAudiences())
    );

    server.registerTool(
        "sms_upload_contacts",
        {
            title: "Upload SMS contacts",
            description: "Upsert SMS contacts into an audience.",
            inputSchema: {
                audienceId: z.string(),
                contacts: z
                    .array(
                        z.object({
                            phone_number: z.string().regex(PHONE_REGEX),
                            name: z.string().nullish(),
                            company_name: z.string().nullish(),
                            source: z.string().nullish(),
                            custom_fields: z.record(z.string(), z.any()).nullish(),
                        })
                    )
                    .min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ audienceId, contacts }) =>
            run(() => upsertSmsContacts(contacts as SmsContactInput[], audienceId))
    );

    server.registerTool(
        "sms_get_settings",
        {
            title: "Get SMS settings",
            description: "Get SMS rate-limit / break settings.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getSmsSettings())
    );

    server.registerTool(
        "sms_get_stats",
        {
            title: "Get SMS stats",
            description: "Check whether the SMS sending limit is currently exceeded.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(async () => ({ isLimitExceeded: await getSmsStats() }))
    );

    server.registerTool(
        "sms_complete_campaign",
        {
            title: "Complete SMS campaign",
            description: "Mark an SMS campaign as completed.",
            inputSchema: { campaignId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ campaignId }) =>
            run(async () => {
                const result = await updateSmsCampaignToCompleted(campaignId);
                if (!result.success) throw new Error(result.error ?? "Failed to complete campaign");
                return { campaignId, completed: true };
            })
    );
};
