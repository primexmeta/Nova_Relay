import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    getAllAudiences,
    insertMultipleContacts,
    getEmailAudiences,
    upsertEmailContacts,
    getSmsAudiences,
    upsertSmsContacts,
    isContactOptedOut,
    markContactOptedOut,
    type InsertContactData,
    type EmailContactInput,
    type SmsContactInput,
} from "../../../supabase";
import { run } from "../helpers";

const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

/**
 * CRM MCP tools — unified contact/audience management across channels plus the
 * cross-channel opt-out registry.
 */
export const registerCrmTools = (server: McpServer): void => {
    // ── Audiences ────────────────────────────────────────────────────────
    server.registerTool(
        "crm_list_whatsapp_audiences",
        {
            title: "List WhatsApp audiences",
            description: "List WhatsApp audiences with contact counts.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getAllAudiences())
    );

    server.registerTool(
        "crm_list_email_audiences",
        {
            title: "List email audiences",
            description: "List email audiences with contact counts.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getEmailAudiences())
    );

    server.registerTool(
        "crm_list_sms_audiences",
        {
            title: "List SMS audiences",
            description: "List SMS audiences with contact counts.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => getSmsAudiences())
    );

    // ── Contact upload ───────────────────────────────────────────────────
    server.registerTool(
        "crm_add_whatsapp_contacts",
        {
            title: "Add WhatsApp contacts",
            description: "Insert WhatsApp contacts into an audience.",
            inputSchema: {
                audienceId: z.string(),
                contacts: z
                    .array(
                        z.object({
                            phone_number: z.string().regex(PHONE_REGEX),
                            name: z.string().optional(),
                            company_name: z.string().optional(),
                        })
                    )
                    .min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ audienceId, contacts }) =>
            run(() =>
                insertMultipleContacts(
                    contacts.map(
                        (c): InsertContactData => ({
                            phone_number: c.phone_number,
                            name: c.name,
                            company_name: c.company_name,
                            audience_id: audienceId,
                            source: "mcp_upload",
                        })
                    )
                )
            )
    );

    server.registerTool(
        "crm_add_email_contacts",
        {
            title: "Add email contacts",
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
        "crm_add_sms_contacts",
        {
            title: "Add SMS contacts",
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
                        })
                    )
                    .min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ audienceId, contacts }) =>
            run(() => upsertSmsContacts(contacts as SmsContactInput[], audienceId))
    );

    // ── Opt-out registry ─────────────────────────────────────────────────
    server.registerTool(
        "crm_check_opt_out",
        {
            title: "Check opt-out status",
            description: "Check whether a contact has opted out on a channel.",
            inputSchema: { platform: z.enum(["whatsapp", "email"]), contactIdentifier: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ platform, contactIdentifier }) =>
            run(async () => ({
                platform,
                contactIdentifier,
                optedOut: await isContactOptedOut(platform, contactIdentifier),
            }))
    );

    server.registerTool(
        "crm_mark_opted_out",
        {
            title: "Mark contact opted out",
            description: "Add a contact to the opt-out registry for a channel (suppresses future automation).",
            inputSchema: { platform: z.enum(["whatsapp", "email"]), contactIdentifier: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ platform, contactIdentifier }) =>
            run(async () => {
                await markContactOptedOut(platform, contactIdentifier);
                return { platform, contactIdentifier, optedOut: true };
            })
    );
};
