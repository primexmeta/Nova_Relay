import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { defineTool, type McpContext } from "../helpers";
import { patchConversation } from "../../../inbox";
import { inboxConversation } from "./whatsappShared";

/** Set the blocked flag on the dashboard inbox conversation too. Never throws. */
const mirrorBlocked = async (contactId: string, blocked: boolean): Promise<void> => {
    const conv = await inboxConversation(contactId);
    if (conv) await patchConversation(conv.id, { blocked }).catch(() => null);
};

/** Phone address-book tools. Ids are WhatsApp ids, e.g. "919876543210@c.us". */
export const registerContactTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_list_contacts",
        title: "List contacts",
        description: "List the contacts the phone knows. Optionally limit the count.",
        scope: "read",
        inputSchema: { limit: z.number().int().positive().max(1000).optional() },
        handler: ({ limit }) => svc.listContacts(ctx.resolveClient(), limit),
    });

    defineTool(server, {
        name: "wa_get_contact",
        title: "Get contact",
        description: "Fetch one contact by WhatsApp id (e.g. 919876543210@c.us).",
        scope: "read",
        inputSchema: { contactId: z.string().describe("WhatsApp contact id, e.g. 919876543210@c.us") },
        handler: ({ contactId }) => svc.getContact(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_get_profile_pic",
        title: "Get profile picture URL",
        description: "A contact's profile photo URL, when their privacy settings allow it.",
        scope: "read",
        inputSchema: { contactId: z.string() },
        handler: ({ contactId }) => svc.getProfilePicUrl(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_is_registered_user",
        title: "Check WhatsApp registration",
        description: "Check whether a number or id is on WhatsApp.",
        scope: "read",
        inputSchema: { contactId: z.string() },
        handler: ({ contactId }) => svc.isRegisteredUser(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_get_common_groups",
        title: "Get common groups",
        description: "Group ids you share with a contact.",
        scope: "read",
        inputSchema: { contactId: z.string() },
        handler: ({ contactId }) => svc.getCommonGroups(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_get_country_code",
        title: "Get country code",
        description: "The country code of a WhatsApp number or id.",
        scope: "read",
        inputSchema: { number: z.string() },
        handler: ({ number }) => svc.getCountryCode(ctx.resolveClient(), number),
    });

    defineTool(server, {
        name: "wa_get_formatted_number",
        title: "Get formatted number",
        description: "The human-formatted version of a WhatsApp number or id.",
        scope: "read",
        inputSchema: { number: z.string() },
        handler: ({ number }) => svc.getFormattedNumber(ctx.resolveClient(), number),
    });

    defineTool(server, {
        name: "wa_get_contact_about",
        title: "Get contact about",
        description: "A contact's About text (null when their privacy settings hide it).",
        scope: "read",
        inputSchema: { contactId: z.string() },
        handler: ({ contactId }) => svc.getContactAbout(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_get_contact_device_count",
        title: "Get contact device count",
        description: "How many devices a contact has linked.",
        scope: "read",
        inputSchema: { contactId: z.string().describe("WhatsApp contact id, e.g. 919876543210@c.us") },
        handler: ({ contactId }) => svc.getContactDeviceCount(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_list_blocked_contacts",
        title: "List blocked contacts",
        description: "List the contacts you have blocked.",
        scope: "read",
        inputSchema: {},
        handler: () => svc.listBlockedContacts(ctx.resolveClient()),
    });

    defineTool(server, {
        name: "wa_block_contact",
        title: "Block contact",
        description: "Block a contact. They can no longer message you. Also marked blocked in the dashboard inbox.",
        scope: "admin",
        destructive: true,
        inputSchema: { contactId: z.string() },
        handler: async ({ contactId }) => {
            const result = await svc.blockContact(ctx.resolveClient(), contactId);
            await mirrorBlocked(contactId, true);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_unblock_contact",
        title: "Unblock contact",
        description: "Unblock a contact you blocked before.",
        scope: "write",
        inputSchema: { contactId: z.string() },
        handler: async ({ contactId }) => {
            const result = await svc.unblockContact(ctx.resolveClient(), contactId);
            await mirrorBlocked(contactId, false);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_set_customer_note",
        title: "Set customer note",
        description: "Add or change the WhatsApp Business note for a contact.",
        scope: "write",
        inputSchema: { contactId: z.string(), note: z.string() },
        handler: ({ contactId, note }) => svc.setCustomerNote(ctx.resolveClient(), contactId, note),
    });

    defineTool(server, {
        name: "wa_get_customer_note",
        title: "Get customer note",
        description: "Read the WhatsApp Business note for a contact.",
        scope: "read",
        inputSchema: { contactId: z.string() },
        handler: ({ contactId }) => svc.getCustomerNote(ctx.resolveClient(), contactId),
    });

    defineTool(server, {
        name: "wa_save_addressbook_contact",
        title: "Save addressbook contact",
        description: "Create or edit a contact in the phone's address book.",
        scope: "write",
        inputSchema: {
            phoneNumber: z.string(),
            firstName: z.string(),
            lastName: z.string(),
            syncToAddressbook: z.boolean().optional(),
        },
        handler: ({ phoneNumber, firstName, lastName, syncToAddressbook }) =>
            svc.saveAddressbookContact(ctx.resolveClient(), phoneNumber, firstName, lastName, syncToAddressbook),
    });

    defineTool(server, {
        name: "wa_delete_addressbook_contact",
        title: "Delete addressbook contact",
        description: "Remove a contact from the phone's address book.",
        scope: "admin",
        destructive: true,
        inputSchema: { phoneNumber: z.string() },
        handler: ({ phoneNumber }) => svc.deleteAddressbookContact(ctx.resolveClient(), phoneNumber),
    });
};
