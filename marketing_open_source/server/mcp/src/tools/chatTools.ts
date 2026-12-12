import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { run, type McpContext } from "../helpers";

/**
 * Chat tools — wraps the unused chat-management whatsapp-web.js methods
 * (archive/pin/mute/mark/seen/history/clear/delete).
 */
export const registerChatTools = (server: McpServer, ctx: McpContext): void => {
    server.registerTool(
        "wa_list_chats",
        {
            title: "List chats",
            description: "List all chats (personal + group) for the connected account. Optionally limit the count.",
            inputSchema: { limit: z.number().int().positive().max(1000).optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ limit }) => run(() => svc.listChats(ctx.resolveClient(), limit))
    );

    server.registerTool(
        "wa_get_chat",
        {
            title: "Get chat",
            description: "Fetch a single chat by ID. Returns group metadata if the chat is a group.",
            inputSchema: { chatId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.getChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_fetch_messages",
        {
            title: "Fetch chat messages",
            description: "Load recent messages from a chat (earliest→latest). Use limit and optional fromMe filter.",
            inputSchema: {
                chatId: z.string(),
                limit: z.number().int().positive().max(500).optional(),
                fromMe: z.boolean().optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ chatId, limit, fromMe }) => run(() => svc.fetchMessages(ctx.resolveClient(), chatId, limit, fromMe))
    );

    server.registerTool(
        "wa_get_pinned_messages",
        {
            title: "Get pinned messages",
            description: "Get the pinned messages in a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.getPinnedMessages(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_archive_chat",
        {
            title: "Archive chat",
            description: "Archive a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.archiveChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_unarchive_chat",
        {
            title: "Unarchive chat",
            description: "Unarchive a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.unarchiveChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_pin_chat",
        {
            title: "Pin chat",
            description: "Pin a chat to the top of the list.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.pinChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_unpin_chat",
        {
            title: "Unpin chat",
            description: "Unpin a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.unpinChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_mute_chat",
        {
            title: "Mute chat",
            description: "Mute a chat. Omit unmuteDate to mute forever; otherwise pass an ISO date string.",
            inputSchema: { chatId: z.string(), unmuteDate: z.string().datetime().optional() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId, unmuteDate }) => run(() => svc.muteChat(ctx.resolveClient(), chatId, unmuteDate))
    );

    server.registerTool(
        "wa_unmute_chat",
        {
            title: "Unmute chat",
            description: "Unmute a chat.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.unmuteChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_mark_chat_unread",
        {
            title: "Mark chat unread",
            description: "Mark a chat as unread.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.markChatUnread(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_mark_chat_seen",
        {
            title: "Mark chat seen",
            description: "Mark a chat as seen (sends read receipts).",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.markChatSeen(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_sync_history",
        {
            title: "Sync chat history",
            description: "Trigger a history sync for a chat so older messages become available.",
            inputSchema: { chatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.syncHistory(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_clear_chat",
        {
            title: "Clear chat messages",
            description: "Delete all messages from a chat (keeps the chat). Destructive and irreversible.",
            inputSchema: { chatId: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.clearChat(ctx.resolveClient(), chatId))
    );

    server.registerTool(
        "wa_delete_chat",
        {
            title: "Delete chat",
            description: "Delete an entire chat. Destructive and irreversible.",
            inputSchema: { chatId: z.string() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ chatId }) => run(() => svc.deleteChat(ctx.resolveClient(), chatId))
    );
};
