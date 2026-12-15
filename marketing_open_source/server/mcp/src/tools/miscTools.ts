import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Location, Poll } from "whatsapp-web.js";
import * as svc from "../whatsappService";
import { defineTool, type McpContext } from "../helpers";
import { readConnection } from "../../../data/src/whatsapp/connection";
import { checkImmediateSend, recordSent } from "./whatsappShared";

/** Rich content sends, labels, presence and profile, session health. */
export const registerMiscTools = (server: McpServer, ctx: McpContext): void => {
    // Rich content (sends at once, F6)
    defineTool(server, {
        name: "wa_send_location",
        title: "Send location",
        description: "Send a location pin to a chat. Goes out at once; skips opted-out people; shared limit of 20 immediate sends a minute.",
        scope: "write",
        sends: true,
        inputSchema: {
            chatId: z.string(),
            latitude: z.number().min(-90).max(90),
            longitude: z.number().min(-180).max(180),
            name: z.string().optional(),
            address: z.string().optional(),
            url: z.string().url().optional(),
        },
        handler: async ({ chatId, latitude, longitude, name, address, url }) => {
            const client = ctx.resolveClient();
            const refused = await checkImmediateSend(chatId);
            if (refused) return refused;
            const sent = await client.sendMessage(chatId, new Location(latitude, longitude, { name, address, url }));
            await recordSent(chatId, sent, `📍 ${name ?? `${latitude}, ${longitude}`}${address ? `\n${address}` : ""}`, { type: "location" });
            return svc.mapMessage(sent);
        },
    });

    defineTool(server, {
        name: "wa_send_poll",
        title: "Send poll",
        description: "Send a poll (2 to 12 options) to a chat. Goes out at once; skips opted-out people; shared immediate-send limit.",
        scope: "write",
        sends: true,
        inputSchema: {
            chatId: z.string(),
            question: z.string().min(1).max(255),
            options: z.array(z.string().min(1).max(100)).min(2).max(12),
            allowMultipleAnswers: z.boolean().optional(),
        },
        handler: async ({ chatId, question, options, allowMultipleAnswers }) => {
            const client = ctx.resolveClient();
            const refused = await checkImmediateSend(chatId);
            if (refused) return refused;
            const poll = new Poll(question, options, { allowMultipleAnswers: allowMultipleAnswers ?? false, messageSecret: undefined });
            const sent = await client.sendMessage(chatId, poll);
            await recordSent(chatId, sent, `📊 ${question}\n${options.map((o) => `○ ${o}`).join("\n")}`);
            return svc.mapMessage(sent);
        },
    });

    defineTool(server, {
        name: "wa_get_poll_votes",
        title: "Get poll votes",
        description: "The votes on a poll message.",
        scope: "read",
        inputSchema: { messageId: z.string() },
        handler: ({ messageId }) => svc.getPollVotes(ctx.resolveClient(), messageId),
    });

    defineTool(server, {
        name: "wa_send_contact_card",
        title: "Send contact card",
        description: "Share a contact's card in a chat. Goes out at once; skips opted-out people; shared immediate-send limit.",
        scope: "write",
        sends: true,
        inputSchema: { chatId: z.string(), contactId: z.string() },
        handler: async ({ chatId, contactId }) => {
            const client = ctx.resolveClient();
            const refused = await checkImmediateSend(chatId);
            if (refused) return refused;
            const contact = await client.getContactById(contactId);
            const sent = await client.sendMessage(chatId, contact);
            const label = contact.name || contact.pushname || (contact.number ? `+${contact.number}` : "Contact");
            await recordSent(chatId, sent, `👤 ${label}${contact.number ? `\n+${contact.number}` : ""}`);
            return svc.mapMessage(sent);
        },
    });

    // Labels (WhatsApp Business)
    defineTool(server, {
        name: "wa_list_labels",
        title: "List labels",
        description: "List the WhatsApp Business labels.",
        scope: "read",
        inputSchema: {},
        handler: () => svc.listLabels(ctx.resolveClient()),
    });

    defineTool(server, {
        name: "wa_get_chat_labels",
        title: "Get chat labels",
        description: "The labels on a chat.",
        scope: "read",
        inputSchema: { chatId: z.string() },
        handler: ({ chatId }) => svc.getChatLabels(ctx.resolveClient(), chatId),
    });

    defineTool(server, {
        name: "wa_get_chats_by_label",
        title: "Get chats by label",
        description: "List the chats that have a label.",
        scope: "read",
        inputSchema: { labelId: z.string() },
        handler: ({ labelId }) => svc.getChatsByLabel(ctx.resolveClient(), labelId),
    });

    defineTool(server, {
        name: "wa_set_chat_labels",
        title: "Set chat labels",
        description:
            "Replace the labels on one or more chats: each chat ends up with exactly labelIds. Labels not in the list are removed; an empty list removes them all.",
        scope: "write",
        inputSchema: { chatIds: z.array(z.string()).min(1), labelIds: z.array(z.string()) },
        handler: ({ chatIds, labelIds }) => svc.setChatLabels(ctx.resolveClient(), chatIds, labelIds),
    });

    // Presence and profile (other people see these)
    defineTool(server, {
        name: "wa_set_presence",
        title: "Set presence",
        description: "Show the account as online (available) or offline.",
        scope: "write",
        sends: true,
        inputSchema: { available: z.boolean() },
        handler: ({ available }) => svc.setPresence(ctx.resolveClient(), available),
    });

    defineTool(server, {
        name: "wa_set_status",
        title: "Set About text",
        description: "Change the account's About text.",
        scope: "write",
        sends: true,
        inputSchema: { status: z.string().max(139) },
        handler: ({ status }) => svc.setStatus(ctx.resolveClient(), status),
    });

    defineTool(server, {
        name: "wa_set_display_name",
        title: "Set display name",
        description: "Change the account's display name.",
        scope: "write",
        sends: true,
        inputSchema: { displayName: z.string().min(1).max(25) },
        handler: ({ displayName }) => svc.setDisplayName(ctx.resolveClient(), displayName),
    });

    defineTool(server, {
        name: "wa_send_typing_state",
        title: "Send typing or recording state",
        description: "Show typing or recording in a chat, or stop it.",
        scope: "write",
        sends: true,
        inputSchema: { chatId: z.string(), state: z.enum(["typing", "recording", "stop"]) },
        handler: ({ chatId, state }) => svc.sendTypingState(ctx.resolveClient(), chatId, state),
    });

    // Session and health
    defineTool(server, {
        name: "wa_get_state",
        title: "Get connection state",
        description: "The WhatsApp Web connection state (e.g. CONNECTED).",
        scope: "read",
        inputSchema: {},
        handler: () => svc.getState(ctx.resolveClient()),
    });

    defineTool(server, {
        name: "wa_get_connection_info",
        title: "Get connection info",
        description:
            "The account (number, name, platform) and state, plus the saved connection row: whether it should be connected (desired), status and the last error (status_detail).",
        scope: "read",
        inputSchema: {},
        handler: async () => {
            const connection = await readConnection();
            let account: unknown = null;
            let accountError: string | null = null;
            try {
                account = await svc.getConnectionInfo(ctx.resolveClient());
            } catch (error) {
                accountError = error instanceof Error ? error.message : String(error);
            }
            return account && typeof account === "object"
                ? { ...(account as Record<string, unknown>), connection }
                : { connected: false, error: accountError, connection };
        },
    });

    defineTool(server, {
        name: "wa_get_wweb_version",
        title: "Get WhatsApp Web version",
        description: "The WhatsApp Web version running now.",
        scope: "read",
        inputSchema: {},
        handler: () => svc.getWWebVersion(ctx.resolveClient()),
    });
};
