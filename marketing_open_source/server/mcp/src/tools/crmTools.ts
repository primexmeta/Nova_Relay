import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    getAllAudiences,
    insertMultipleContacts,
    isContactOptedOut,
    markContactOptedOut,
    type InsertContactData,
} from "../../../data";
import { run } from "../helpers";

const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

/**
 * CRM MCP tools — WhatsApp contact/audience management plus the opt-out registry.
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

    // ── Opt-out registry ─────────────────────────────────────────────────
    server.registerTool(
        "crm_check_opt_out",
        {
            title: "Check opt-out status",
            description: "Check whether a contact has opted out on a channel.",
            inputSchema: { platform: z.enum(["whatsapp"]), contactIdentifier: z.string() },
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
            inputSchema: { platform: z.enum(["whatsapp"]), contactIdentifier: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ platform, contactIdentifier }) =>
            run(async () => {
                await markContactOptedOut(platform, contactIdentifier);
                return { platform, contactIdentifier, optedOut: true };
            })
    );
};
