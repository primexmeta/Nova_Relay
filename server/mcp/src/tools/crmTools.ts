import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import {
    listAudiences,
    getAudienceWithContacts,
    createAudience,
    deleteAudience,
    addAudienceContacts,
    updateAudienceContact,
    deleteAudienceContacts,
    unsubscribeAudienceContacts,
    listAudienceGroups,
    linkAudienceGroups,
    unlinkAudienceGroup,
} from "../../../data/src/audiences/audiences";
import { listSavedContacts, addSavedContact, setSavedContactAiReply } from "../../../data/src/contacts/contacts";
import { getChatAi, setChatAi } from "../../../data/src/chatAi/chatAi";
import { errResult, okResult } from "../../../config/src/apiResult";
import { checkOptOut, markOptedOut } from "../../../data/src/optOuts/optOuts";
import { registerCampaignTools } from "./campaignTools";

const phone = z.string().regex(/^\+?[1-9]\d{7,14}$/, "8-15 digits, optionally starting with +");
const contactInput = z.object({
    phone_number: phone,
    name: z.string().max(200).optional(),
    company_name: z.string().max(200).optional(),
    custom_fields: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Audiences and their contacts and groups, the Contacts page, the opt-out list, plus templates, media and
 * campaigns (campaignTools.ts). Every tool calls the same server/data functions as the dashboard and /v1.
 */
export const registerCrmTools = (server: McpServer): void => {
    // ── audiences (T100-T110) ───────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_list_audiences",
        title: "List audiences",
        description: "List audiences, newest first, with is_group and contact_count (phone contacts, or linked groups for a group audience).",
        inputSchema: {},
        handler: () => listAudiences({ withCounts: true }),
    });
    defineTool(server, {
        name: "crm_list_whatsapp_audiences",
        title: "List audiences",
        description: "Old name of crm_list_audiences.",
        hidden: true,
        inputSchema: {},
        handler: () => listAudiences({ withCounts: true }),
    });

    defineTool(server, {
        name: "crm_get_audience",
        title: "Get an audience",
        description: "One audience with a page of its contacts (newest first) and the total count.",
        inputSchema: {
            audience_id: z.string(),
            limit: z.number().int().min(1).max(500).optional().describe("Contacts per page, default 100"),
            offset: z.number().int().min(0).optional(),
        },
        handler: ({ audience_id, limit, offset }) => getAudienceWithContacts(audience_id, { limit, offset }),
    });

    defineTool(server, {
        name: "crm_create_audience",
        title: "Create an audience",
        description: "Create an audience. is_group true makes a group audience (link WhatsApp groups to it); otherwise it holds phone contacts.",
        inputSchema: {
            name: z.string().min(1).max(200),
            description: z.string().max(1000).optional(),
            is_group: z.boolean().optional(),
        },
        handler: (args) => createAudience(args),
    });

    defineTool(server, {
        name: "crm_delete_audience",
        title: "Delete an audience",
        description: "Delete an audience with all its contacts and linked groups. Campaigns that used it stay, without an audience.",
        inputSchema: { audience_id: z.string() },
        handler: ({ audience_id }) => deleteAudience(audience_id),
    });

    defineTool(server, {
        name: "crm_add_audience_contacts",
        title: "Add contacts to an audience",
        description:
            "Add phone contacts to an audience (up to 5000). A number may be in several audiences; one already in this audience is reported per row in `failed`.",
        inputSchema: { audience_id: z.string(), contacts: z.array(contactInput).min(1).max(5000) },
        handler: ({ audience_id, contacts }) => addAudienceContacts(audience_id, contacts, "mcp_upload"),
    });
    defineTool(server, {
        name: "crm_add_whatsapp_contacts",
        title: "Add contacts to an audience",
        description: "Old name of crm_add_audience_contacts.",
        hidden: true,
        inputSchema: {
            audienceId: z.string(),
            contacts: z.array(contactInput.pick({ phone_number: true, name: true, company_name: true })).min(1).max(5000),
        },
        handler: ({ audienceId, contacts }) => addAudienceContacts(audienceId, contacts, "mcp_upload"),
    });

    defineTool(server, {
        name: "crm_update_audience_contact",
        title: "Edit an audience contact",
        description: "Change a contact's number, name, company, custom fields or subscription. Only the fields given change.",
        inputSchema: {
            audience_id: z.string(),
            contact_id: z.string(),
            phone_number: phone.optional(),
            name: z.string().max(200).nullable().optional(),
            company_name: z.string().max(200).nullable().optional(),
            subscription_status: z.enum(["subscribed", "unsubscribed"]).optional(),
            custom_fields: z.record(z.string(), z.unknown()).nullable().optional(),
        },
        handler: ({ audience_id, contact_id, ...patch }) => updateAudienceContact(contact_id, patch, audience_id),
    });

    defineTool(server, {
        name: "crm_delete_audience_contacts",
        title: "Delete audience contacts",
        description: "Delete contacts from an audience, with their campaign sending history.",
        inputSchema: { audience_id: z.string(), contact_ids: z.array(z.string()).min(1).max(5000) },
        handler: ({ audience_id, contact_ids }) => deleteAudienceContacts(contact_ids, audience_id),
    });

    defineTool(server, {
        name: "crm_unsubscribe_audience_contacts",
        title: "Unsubscribe audience contacts",
        description: "Mark contacts unsubscribed. Campaigns, API messages and MCP sends then skip their numbers.",
        inputSchema: { audience_id: z.string(), contact_ids: z.array(z.string()).min(1).max(5000) },
        handler: ({ audience_id, contact_ids }) => unsubscribeAudienceContacts(contact_ids, audience_id),
    });

    defineTool(server, {
        name: "crm_list_audience_groups",
        title: "List an audience's groups",
        description: "WhatsApp groups linked to a group audience.",
        inputSchema: { audience_id: z.string() },
        handler: ({ audience_id }) => listAudienceGroups(audience_id),
    });

    defineTool(server, {
        name: "crm_link_audience_groups",
        title: "Link groups to an audience",
        description: "Link WhatsApp groups (ids ending in @g.us, see wa_list_groups) to a group audience. Already linked groups are listed in already_linked.",
        inputSchema: {
            audience_id: z.string(),
            groups: z.array(z.object({ group_id: z.string(), group_name: z.string().max(200).optional() })).min(1).max(500),
        },
        handler: ({ audience_id, groups }) => linkAudienceGroups(audience_id, groups),
    });

    defineTool(server, {
        name: "crm_unlink_audience_group",
        title: "Unlink a group",
        description: "Remove one WhatsApp group from a group audience. The group itself is not touched.",
        inputSchema: { audience_id: z.string(), group_id: z.string() },
        handler: ({ audience_id, group_id }) => unlinkAudienceGroup(audience_id, group_id),
    });

    // ── Bot replies per chat ────────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "wa_get_chat_ai",
        title: "Bot replies for a chat",
        description:
            "Whether bots (AI replies, FAQ, flows and the other reply automations) answer this person: on, off (turned off for them) or paused (a person replied in the chat, so bots wait until paused_until).",
        inputSchema: { phone: z.string().describe("Phone number with country code, or a chat id like 919800000001@c.us") },
        handler: async ({ phone }) => {
            const ai = await getChatAi(phone);
            return ai ? okResult(ai) : errResult("invalid_input", "Give a phone number with country code (not a group).");
        },
    });

    defineTool(server, {
        name: "wa_set_chat_ai",
        title: "Turn bot replies on or off for a chat",
        description:
            "Turn bot replies (AI, FAQ, flows) off for one person until turned back on, or on again (which also ends a pause). Note: any message a person sends in a chat (dashboard, phone, API, MCP) already pauses the bots there for the hours set on the AI card.",
        inputSchema: {
            phone: z.string().describe("Phone number with country code, or a chat id like 919800000001@c.us"),
            on: z.boolean().describe("true: bots answer this person; false: they stay quiet in this chat"),
        },
        handler: async ({ phone, on }) => {
            const ai = await setChatAi(phone, on);
            return ai ? okResult(ai) : errResult("invalid_input", "Give a phone number with country code (not a group).");
        },
    });

    // ── Contacts page (T111-T113) ───────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_list_contacts",
        title: "List saved contacts",
        description: "Contacts on the Contacts page (saved numbers with the per-contact AI reply switch), newest first.",
        inputSchema: {
            search: z.string().max(100).optional().describe("Part of a name or number"),
            audience_id: z.string().optional(),
            limit: z.number().int().min(1).max(500).optional(),
            offset: z.number().int().min(0).optional(),
        },
        handler: ({ search, audience_id, limit, offset }) => listSavedContacts({ search, audienceId: audience_id, limit: limit ?? 100, offset }),
    });

    defineTool(server, {
        name: "crm_add_contact",
        title: "Add a saved contact",
        description: "Save a number on the Contacts page, in a contact audience.",
        inputSchema: {
            audience_id: z.string(),
            phone_number: phone,
            name: z.string().max(200).optional(),
            ai_auto_reply: z.boolean().optional(),
        },
        handler: (args) => addSavedContact(args),
    });

    defineTool(server, {
        name: "crm_set_contact_ai_reply",
        title: "AI reply on or off for a contact",
        description: "Turn AI auto-replies on or off for one saved contact.",
        inputSchema: { contact_id: z.string(), enabled: z.boolean() },
        handler: ({ contact_id, enabled }) => setSavedContactAiReply(contact_id, enabled),
    });

    // ── opt-outs (numbers normalised) ────────────────────────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "crm_check_opt_out",
        title: "Check opt-out",
        description:
            "Is this number opted out (replied STOP, or unsubscribed in an audience)? Any format works: +91..., 91..., 91...@c.us. Opted-out numbers get no campaigns or one-to-one sends.",
        inputSchema: {
            contact: z.string().optional().describe("Phone number or WhatsApp id"),
            contactIdentifier: z.string().optional().describe("Old name of contact"),
            platform: z.enum(["whatsapp"]).optional(),
        },
        handler: ({ contact, contactIdentifier }) => checkOptOut(contact ?? contactIdentifier ?? ""),
    });

    defineTool(server, {
        name: "crm_mark_opted_out",
        title: "Opt a number out",
        description: "Add a number to the opt-out list (as if it replied STOP). Campaigns, API messages, MCP sends and automations then skip it.",
        inputSchema: {
            contact: z.string().optional().describe("Phone number or WhatsApp id"),
            contactIdentifier: z.string().optional().describe("Old name of contact"),
            platform: z.enum(["whatsapp"]).optional(),
        },
        handler: ({ contact, contactIdentifier }) => markOptedOut(contact ?? contactIdentifier ?? ""),
    });

    // templates, media, campaigns (T116-T128)
    registerCampaignTools(server);
};
