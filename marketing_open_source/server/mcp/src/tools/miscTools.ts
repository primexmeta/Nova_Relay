import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { run, type McpContext } from "../helpers";

/**
 * Rich-content, label, presence/profile and session/health tools.
 * Send tools here are outward-facing (they message real chats).
 */
export const registerMiscTools = (server: McpServer, ctx: McpContext): void => {
    // ── Rich content (send) ──────────────────────────────────────────────
    server.registerTool(
        "wa_send_location",
        {
            title: "Send location",
            description: "Send a location pin to a chat. Outward-facing — messages a real chat.",
            inputSchema: {
                chatId: z.string(),
                latitude: z.number(),
                longitude: z.number(),
                name: z.string().optional(),
                address: z.string().optional(),
                url: z.string().url().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ chatId, latitude, longitude, name, address, url }) =>
            run(() => svc.sendLocation(ctx.resolveClient(), chatId, latitude, longitude, name, address, url))
    );

    server.registerTool(
        "wa_send_poll",
        {
            title: "Send poll",
            description: "Send a poll to a chat. Outward-facing — messages a real chat.",
            inputSchema: {
                chatId: z.string(),
                question: z.string(),
                options: z.array(z.string()).min(2).max(12),
                allowMultipleAnswers: z.boolean().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ chatId, question, options, allowMultipleAnswers }) =>
            run(() => svc.sendPoll(ctx.resolveClient(), chatId, question, options, allowMultipleAnswers))
    );

    server.registerTool(
        "wa_get_poll_votes",
        {
            title: "Get poll votes",
            description: "Get the votes cast on a poll message.",
            inputSchema: { messageId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.getPollVotes(ctx.resolveClient(), messageId))
    );

    server.registerTool(
        "wa_send_contact_card",
        {
            title: "Send contact card",
            description: "Share a contact's vCard into a chat. Outward-facing — messages a real chat.",
            inputSchema: { chatId: z.string(), contactId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId, contactId }) => run(() => svc.sendContactCard(ctx.resolveClient(), chatId, contactId))
    );

    // ── Labels (WhatsApp Business) ───────────────────────────────────────
    server.registerTool(
        "wa_list_labels",
        {
            title: "List labels",
            description: "List all WhatsApp Business labels.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => svc.listLabels(ctx.resolveClient()))
    );

    server.registerTool(
        "wa_get_chat_labels",
        {
            title: "Get chat labels",
            description: "Get the labels assigned to a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.getChatLabels(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_get_chats_by_label",
        {
            title: "Get chats by label",
            description: "List all chats assigned a given label.",
            inputSchema: { labelId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ labelId }) => run(() => svc.getChatsByLabel(ctx.resolveClient(), labelId))
    );

    server.registerTool(
        "wa_set_chat_labels",
        {
            title: "Set chat labels",
            description: "Add or remove labels across one or more chats.",
            inputSchema: { chatIds: z.array(z.string()).min(1), labelIds: z.array(z.string()) },
            annotations: { openWorldHint: true },
        },
        async ({ chatIds, labelIds }) => run(() => svc.setChatLabels(ctx.resolveClient(), chatIds, labelIds))
    );

    // ── Presence / profile ───────────────────────────────────────────────
    server.registerTool(
        "wa_set_presence",
        {
            title: "Set presence",
            description: "Mark the connected account online (available) or offline (unavailable).",
            inputSchema: { available: z.boolean() },
            annotations: { openWorldHint: true },
        },
        async ({ available }) => run(() => svc.setPresence(ctx.resolveClient(), available))
    );

    server.registerTool(
        "wa_set_status",
        {
            title: "Set status message",
            description: "Set the connected account's 'about' / status message.",
            inputSchema: { status: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ status }) => run(() => svc.setStatus(ctx.resolveClient(), status))
    );

    server.registerTool(
        "wa_set_display_name",
        {
            title: "Set display name",
            description: "Set the connected account's display name (push name).",
            inputSchema: { displayName: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ displayName }) => run(() => svc.setDisplayName(ctx.resolveClient(), displayName))
    );

    server.registerTool(
        "wa_send_typing_state",
        {
            title: "Send typing/recording state",
            description: "Show a typing or recording indicator in a chat, or stop it.",
            inputSchema: { chatId: z.string(), state: z.enum(["typing", "recording", "stop"]) },
            annotations: { openWorldHint: true },
        },
        async ({ chatId, state }) => run(() => svc.sendTypingState(ctx.resolveClient(), chatId, state))
    );

    // ── Session / health ─────────────────────────────────────────────────
    server.registerTool(
        "wa_get_state",
        {
            title: "Get connection state",
            description: "Get the current WhatsApp Web connection state (e.g. CONNECTED).",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => svc.getState(ctx.resolveClient()))
    );

    server.registerTool(
        "wa_get_connection_info",
        {
            title: "Get connection info",
            description: "Get the connected account's identity (number, push name, platform) and state.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => svc.getConnectionInfo(ctx.resolveClient()))
    );

    server.registerTool(
        "wa_get_wweb_version",
        {
            title: "Get WhatsApp Web version",
            description: "Return the WhatsApp Web version currently running.",
            inputSchema: {},
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async () => run(() => svc.getWWebVersion(ctx.resolveClient()))
    );
};
