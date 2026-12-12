import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { env, sendEmail, fetchReceivedEmails, fetchReceivedEmailById } from "../../../config";
import {
    getEmailAudiences,
    getEmailAudienceById,
    upsertEmailContacts,
    getEmailInboxGroupedBySender,
    getEmailsBySender,
    markEmailAsRead,
    getEmailCampaignPendingCount,
    updateEmailCampaignStatus,
    updateEmailContactToUnsubscribed,
    type EmailContactInput,
} from "../../../supabase";
import { run } from "../helpers";

/**
 * Email MCP tools — wraps the existing Resend client and email data-layer
 * (audiences, contacts, inbox, campaigns). Sending requires the Resend client to
 * be initialised (it is, in the running backend).
 */
export const registerEmailTools = (server: McpServer): void => {
    server.registerTool(
        "email_send",
        {
            title: "Send email",
            description:
                "Send an email via Resend. `from` defaults to the configured MAIL_SENDER. Outward-facing.",
            inputSchema: {
                to: z.union([z.string(), z.array(z.string())]),
                subject: z.string(),
                html: z.string().optional(),
                text: z.string().optional(),
                from: z.string().optional(),
                replyTo: z.string().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ to, subject, html, text, from, replyTo }) =>
            run(async () => {
                const result = await sendEmail({
                    from: from ?? env.mailSender,
                    to,
                    subject,
                    html,
                    text,
                    replyTo,
                });
                if (!result) throw new Error("Failed to send email (check Resend configuration).");
                return result;
            })
    );

    server.registerTool(
        "email_list_audiences",
        {
            title: "List email audiences",
            description: "List all email audiences with contact counts.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getEmailAudiences())
    );

    server.registerTool(
        "email_get_audience",
        {
            title: "Get email audience",
            description: "Fetch a single email audience by ID.",
            inputSchema: { audienceId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ audienceId }) => run(() => getEmailAudienceById(audienceId))
    );

    server.registerTool(
        "email_upload_contacts",
        {
            title: "Upload email contacts",
            description: "Upsert email contacts into an audience.",
            inputSchema: {
                audienceId: z.string(),
                contacts: z
                    .array(
                        z.object({
                            email: z.string().email(),
                            company_name: z.string().nullish(),
                            company_url: z.string().nullish(),
                            phone_number: z.string().nullish(),
                        })
                    )
                    .min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ audienceId, contacts }) =>
            run(() => upsertEmailContacts(contacts as EmailContactInput[], audienceId))
    );

    server.registerTool(
        "email_inbox_list",
        {
            title: "List inbox emails",
            description: "List received emails grouped by sender. Optionally filter by recipient and paginate.",
            inputSchema: {
                toEmail: z.string().optional(),
                limit: z.number().int().positive().max(200).optional(),
                offset: z.number().int().nonnegative().optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ toEmail, limit, offset }) => run(() => getEmailInboxGroupedBySender({ toEmail, limit, offset }))
    );

    server.registerTool(
        "email_get_by_sender",
        {
            title: "Get emails from sender",
            description: "Fetch all received emails from a specific sender address.",
            inputSchema: {
                fromEmail: z.string(),
                limit: z.number().int().positive().max(200).optional(),
                offset: z.number().int().nonnegative().optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ fromEmail, limit, offset }) => run(() => getEmailsBySender(fromEmail, { limit, offset }))
    );

    server.registerTool(
        "email_mark_read",
        {
            title: "Mark email as read",
            description: "Mark an inbox email as read.",
            inputSchema: { emailId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ emailId }) => run(() => markEmailAsRead(emailId))
    );

    server.registerTool(
        "email_fetch_received",
        {
            title: "Fetch received emails (Resend)",
            description: "Pull received emails directly from the Resend API (not the local inbox table).",
            inputSchema: { limit: z.number().int().positive().max(200).optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ limit }) => run(() => fetchReceivedEmails({ limit }))
    );

    server.registerTool(
        "email_get_received",
        {
            title: "Get received email (Resend)",
            description: "Fetch a single received email's full content from the Resend API by ID.",
            inputSchema: { emailId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ emailId }) => run(() => fetchReceivedEmailById(emailId))
    );

    server.registerTool(
        "email_campaign_pending_count",
        {
            title: "Email campaign pending count",
            description: "Count remaining pending emails for a campaign.",
            inputSchema: { campaignId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ campaignId }) =>
            run(async () => ({ campaignId, pending: await getEmailCampaignPendingCount(campaignId) }))
    );

    server.registerTool(
        "email_set_campaign_status",
        {
            title: "Set email campaign status",
            description: "Set an email campaign's status (active / paused / completed).",
            inputSchema: { campaignId: z.string(), status: z.enum(["active", "paused", "completed"]) },
            annotations: { openWorldHint: true },
        },
        async ({ campaignId, status }) =>
            run(async () => {
                await updateEmailCampaignStatus(campaignId, status);
                return { campaignId, status, updated: true };
            })
    );

    server.registerTool(
        "email_unsubscribe_contact",
        {
            title: "Unsubscribe email contact",
            description: "Mark an email contact as unsubscribed.",
            inputSchema: { contactId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ contactId }) =>
            run(async () => {
                await updateEmailContactToUnsubscribed(contactId);
                return { contactId, unsubscribed: true };
            })
    );
};
