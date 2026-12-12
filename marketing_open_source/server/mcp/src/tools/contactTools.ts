import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { run, type McpContext } from "../helpers";

/**
 * Contact tools — wraps the unused contact-related whatsapp-web.js methods.
 * Chat/contact IDs are WhatsApp JIDs, e.g. "919876543210@c.us".
 */
export const registerContactTools = (server: McpServer, ctx: McpContext): void => {
    server.registerTool(
        "wa_list_contacts",
        {
            title: "List contacts",
            description: "List the WhatsApp contacts saved/known to the connected account. Optionally limit the count.",
            inputSchema: { limit: z.number().int().positive().max(1000).optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ limit }) => run(() => svc.listContacts(ctx.resolveClient(), limit))
    );

    server.registerTool(
        "wa_get_contact",
        {
            title: "Get contact",
            description: "Fetch a single contact's details by WhatsApp ID (e.g. 919876543210@c.us).",
            inputSchema: { contactId: z.string().describe("WhatsApp contact JID, e.g. 919876543210@c.us") },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.getContact(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_get_profile_pic",
        {
            title: "Get profile picture URL",
            description: "Get a contact's profile picture URL, if their privacy settings allow it.",
            inputSchema: { contactId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.getProfilePicUrl(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_is_registered_user",
        {
            title: "Check WhatsApp registration",
            description: "Check whether a contact ID is registered on WhatsApp.",
            inputSchema: { contactId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.isRegisteredUser(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_get_common_groups",
        {
            title: "Get common groups",
            description: "List group IDs the connected account has in common with a contact.",
            inputSchema: { contactId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.getCommonGroups(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_get_country_code",
        {
            title: "Get country code",
            description: "Resolve the country code of a WhatsApp number/ID.",
            inputSchema: { number: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ number }) => run(() => svc.getCountryCode(ctx.resolveClient(), number))
    );

    server.registerTool(
        "wa_get_formatted_number",
        {
            title: "Get formatted number",
            description: "Return the human-formatted version of a WhatsApp number/ID.",
            inputSchema: { number: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ number }) => run(() => svc.getFormattedNumber(ctx.resolveClient(), number))
    );

    server.registerTool(
        "wa_get_contact_about",
        {
            title: "Get contact 'about'",
            description: "Read a contact's current 'about' / status text (null if not permitted).",
            inputSchema: { contactId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.getContactAbout(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_get_contact_device_count",
        {
            title: "Get contact device count",
            description: "Get how many devices a contact has linked.",
            inputSchema: { userId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ userId }) => run(() => svc.getContactDeviceCount(ctx.resolveClient(), userId))
    );

    server.registerTool(
        "wa_list_blocked_contacts",
        {
            title: "List blocked contacts",
            description: "List all contacts blocked by the connected account.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => svc.listBlockedContacts(ctx.resolveClient()))
    );

    server.registerTool(
        "wa_block_contact",
        {
            title: "Block contact",
            description: "Block a contact. This is outward-facing and affects a real relationship.",
            inputSchema: { contactId: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.blockContact(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_unblock_contact",
        {
            title: "Unblock contact",
            description: "Unblock a previously blocked contact.",
            inputSchema: { contactId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.unblockContact(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_set_customer_note",
        {
            title: "Set customer note",
            description: "Add or edit the WhatsApp Business customer note for a contact.",
            inputSchema: { contactId: z.string(), note: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ contactId, note }) => run(() => svc.setCustomerNote(ctx.resolveClient(), contactId, note))
    );

    server.registerTool(
        "wa_get_customer_note",
        {
            title: "Get customer note",
            description: "Read the WhatsApp Business customer note for a contact.",
            inputSchema: { contactId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactId }) => run(() => svc.getCustomerNote(ctx.resolveClient(), contactId))
    );

    server.registerTool(
        "wa_save_addressbook_contact",
        {
            title: "Save addressbook contact",
            description: "Create or edit a contact in the connected account's address book.",
            inputSchema: {
                phoneNumber: z.string(),
                firstName: z.string(),
                lastName: z.string(),
                syncToAddressbook: z.boolean().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ phoneNumber, firstName, lastName, syncToAddressbook }) =>
            run(() =>
                svc.saveAddressbookContact(ctx.resolveClient(), phoneNumber, firstName, lastName, syncToAddressbook)
            )
    );

    server.registerTool(
        "wa_delete_addressbook_contact",
        {
            title: "Delete addressbook contact",
            description: "Remove a contact from the connected account's address book.",
            inputSchema: { phoneNumber: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ phoneNumber }) => run(() => svc.deleteAddressbookContact(ctx.resolveClient(), phoneNumber))
    );
};
