import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import { listTemplates, getTemplate, createTemplate, updateTemplate, deleteTemplate } from "../../../data/src/templates/templates";
import { saveMediaFromUrl } from "../../../data/src/media/media";
import {
    listCampaignsWithStats,
    getCampaignDetails,
    checkAudienceForCampaign,
    scheduleCampaign,
    setCampaignStatus,
    resendCampaign,
    deleteCampaign,
} from "../../../data/src/campaigns/campaigns";

/** crm server: templates, template media and campaigns (T116-T128). Called from registerCrmTools. */
export const registerCampaignTools = (server: McpServer): void => {
    // ── templates (T116-T120) ───────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_list_templates",
        title: "List templates",
        description: "Campaign templates, newest first.",
        scope: "read",
        inputSchema: {},
        handler: () => listTemplates(),
    });

    defineTool(server, {
        name: "crm_get_template",
        title: "Get a template",
        description: "One campaign template.",
        scope: "read",
        inputSchema: { template_id: z.string() },
        handler: ({ template_id }) => getTemplate(template_id),
    });

    const templateFields = {
        description: z.string().max(1000).nullable().optional(),
        message_body: z.string().max(65536).nullable().optional().describe("Text with {{name}}, {{company_name}} or custom-field placeholders"),
        media_url: z.string().max(2000).nullable().optional().describe("A /files/... URL from crm_upload_media, or a public https URL"),
    };

    defineTool(server, {
        name: "crm_create_template",
        title: "Create a template",
        description: "Create a campaign template (starts as draft).",
        scope: "write",
        inputSchema: { name: z.string().min(1).max(200), ...templateFields },
        handler: (args) => createTemplate(args),
    });

    defineTool(server, {
        name: "crm_update_template",
        title: "Update a template",
        description: "Change a template. Only the fields given change; an empty string clears description, body or media.",
        scope: "write",
        inputSchema: { template_id: z.string(), name: z.string().min(1).max(200).optional(), ...templateFields },
        handler: ({ template_id, ...rest }) => updateTemplate(template_id, rest),
    });

    defineTool(server, {
        name: "crm_delete_template",
        title: "Delete a template",
        description: "Delete a campaign template. Campaigns that used it are left without a template.",
        scope: "admin",
        destructive: true,
        inputSchema: { template_id: z.string() },
        handler: ({ template_id }) => deleteTemplate(template_id),
    });

    // ── media (T121) ────────────────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_upload_media",
        title: "Upload template media",
        description: "Download a public file (image, PDF or Word, up to 5 MB) and store it; returns a /files/... URL to use as a template's media_url.",
        scope: "write",
        inputSchema: { url: z.string().url(), filename: z.string().max(200).optional() },
        handler: ({ url, filename }) => saveMediaFromUrl(url, filename),
    });

    // ── campaigns (T122-T128) ───────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_list_campaigns",
        title: "List campaigns",
        description: "Campaigns, newest first, each with stats (total, sent, delivered, read, failed, pending).",
        scope: "read",
        inputSchema: {
            status: z.enum(["active", "inactive", "completed", "paused", "scheduled"]).optional(),
            limit: z.number().int().min(1).max(500).optional(),
        },
        handler: ({ status, limit }) => listCampaignsWithStats({ status, limit: limit ?? 50 }),
    });

    defineTool(server, {
        name: "crm_get_campaign",
        title: "Get a campaign",
        description: "A campaign with its audience and template names, stats and its sending log (newest first, each row with the recipient).",
        scope: "read",
        inputSchema: { campaign_id: z.string(), log_limit: z.number().int().min(0).max(5000).optional().describe("Log rows to return, default 200") },
        handler: ({ campaign_id, log_limit }) => getCampaignDetails(campaign_id, { logLimit: log_limit ?? 200 }),
    });

    defineTool(server, {
        name: "crm_check_campaign_audience",
        title: "Check an audience before a campaign",
        description:
            "How many of the audience's contacts can get this template: total (subscribed, not opted out), sent (already had it), new, opted_out. Group audiences report the number of linked groups.",
        scope: "read",
        inputSchema: { audience_id: z.string(), template_id: z.string() },
        handler: async ({ audience_id, template_id }) => {
            const r = await checkAudienceForCampaign(audience_id, template_id);
            if (r.error !== undefined) return r;
            const { newContactIds: _n, allContactIds: _a, ...summary } = r.data;
            return { data: summary };
        },
    });

    defineTool(server, {
        name: "crm_schedule_campaign",
        title: "Schedule a campaign",
        description:
            "Create a campaign that sends the template to the audience (opted-out and unsubscribed numbers are skipped). It is created as scheduled; set its status to active with crm_set_campaign_status to start sending.",
        scope: "write",
        sends: true,
        inputSchema: {
            audience_id: z.string(),
            template_id: z.string(),
            name: z.string().max(200).optional(),
            mode: z.enum(["new", "all"]).optional().describe("new (default) = only contacts who have not had this template; all = every subscribed contact"),
            delay_min_minutes: z.number().int().min(0).max(10080).optional().describe("Default 1"),
            delay_max_minutes: z.number().int().min(0).max(10080).optional().describe("Default 5"),
        },
        handler: (a) =>
            scheduleCampaign({
                audienceId: a.audience_id,
                templateId: a.template_id,
                name: a.name,
                mode: a.mode ?? "new",
                delayMin: a.delay_min_minutes ?? 1,
                delayMax: a.delay_max_minutes ?? Math.max(5, a.delay_min_minutes ?? 1),
            }),
    });

    defineTool(server, {
        name: "crm_set_campaign_status",
        title: "Set a campaign's status",
        description: "active starts or resumes sending; paused stops it; completed or inactive ends it.",
        scope: "write",
        sends: true,
        inputSchema: { campaign_id: z.string(), status: z.enum(["active", "paused", "completed", "inactive"]) },
        handler: ({ campaign_id, status }) => setCampaignStatus(campaign_id, status),
    });

    defineTool(server, {
        name: "crm_resend_campaign",
        title: "Resend a campaign",
        description: "Create a new scheduled campaign with the same audience, template and delays, for every subscribed, not opted-out contact. Set it active to send.",
        scope: "write",
        sends: true,
        inputSchema: { campaign_id: z.string(), name: z.string().max(200).optional().describe("Base name; \" (Resend)\" is added") },
        handler: ({ campaign_id, name }) => resendCampaign(campaign_id, name),
    });

    defineTool(server, {
        name: "crm_delete_campaign",
        title: "Delete a campaign",
        description: "Delete a campaign and its sending log.",
        scope: "admin",
        destructive: true,
        inputSchema: { campaign_id: z.string() },
        handler: ({ campaign_id }) => deleteCampaign(campaign_id),
    });
};
