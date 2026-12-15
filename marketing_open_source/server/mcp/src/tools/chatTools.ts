import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { defineTool, type McpContext } from "../helpers";
import { clearConversationMessages, deleteConversation, markConversationRead, patchConversation, type ConversationPatch } from "../../../inbox";
import { inboxConversation } from "./whatsappShared";

/** Keep the dashboard inbox in step after a chat change on WhatsApp. Never throws. */
const mirror = async (chatId: string, patch: ConversationPatch): Promise<void> => {
    const conv = await inboxConversation(chatId);
    if (conv) await patchConversation(conv.id, patch).catch(() => null);
};

/** Chat tools on the live WhatsApp session: list, read, archive, pin, mute, mark, sync, clear, delete. */
export const registerChatTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_list_chats",
        title: "List chats",
        description: "List all chats (personal and group) on the phone. Optionally limit the count.",
        scope: "read",
        inputSchema: { limit: z.number().int().positive().max(1000).optional() },
        handler: ({ limit }) => svc.listChats(ctx.resolveClient(), limit),
    });

    defineTool(server, {
        name: "wa_get_chat",
        title: "Get chat",
        description: "Fetch one chat by id. Returns group details when the chat is a group.",
        scope: "read",
        inputSchema: { chatId: z.string() },
        handler: ({ chatId }) => svc.getChat(ctx.resolveClient(), chatId),
    });

    defineTool(server, {
        name: "wa_fetch_messages",
        title: "Fetch chat messages",
        description: "Load recent messages from a chat, oldest first. Use limit and the optional fromMe filter.",
        scope: "read",
        inputSchema: {
            chatId: z.string(),
            limit: z.number().int().positive().max(500).optional(),
            fromMe: z.boolean().optional(),
        },
        handler: ({ chatId, limit, fromMe }) => svc.fetchMessages(ctx.resolveClient(), chatId, limit, fromMe),
    });

    defineTool(server, {
        name: "wa_get_pinned_messages",
        title: "Get pinned messages",
        description: "Get the pinned messages in a chat.",
        scope: "read",
        inputSchema: { chatId: z.string() },
        handler: ({ chatId }) => svc.getPinnedMessages(ctx.resolveClient(), chatId),
    });

    defineTool(server, {
        name: "wa_archive_chat",
        title: "Archive chat",
        description: "Archive a chat.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.archiveChat(ctx.resolveClient(), chatId);
            await mirror(chatId, { archived: true });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_unarchive_chat",
        title: "Unarchive chat",
        description: "Unarchive a chat.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.unarchiveChat(ctx.resolveClient(), chatId);
            await mirror(chatId, { archived: false });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_pin_chat",
        title: "Pin chat",
        description: "Pin a chat to the top of the list.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.pinChat(ctx.resolveClient(), chatId);
            await mirror(chatId, { pinned: true });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_unpin_chat",
        title: "Unpin chat",
        description: "Unpin a chat.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.unpinChat(ctx.resolveClient(), chatId);
            await mirror(chatId, { pinned: false });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_mute_chat",
        title: "Mute chat",
        description: "Mute a chat. Leave out unmuteDate to mute forever; otherwise pass an ISO date.",
        scope: "write",
        inputSchema: { chatId: z.string(), unmuteDate: z.string().datetime().optional() },
        handler: async ({ chatId, unmuteDate }) => {
            const result = await svc.muteChat(ctx.resolveClient(), chatId, unmuteDate);
            await mirror(chatId, { muted_until: unmuteDate ? new Date(unmuteDate).toISOString() : "infinity" });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_unmute_chat",
        title: "Unmute chat",
        description: "Unmute a chat.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.unmuteChat(ctx.resolveClient(), chatId);
            await mirror(chatId, { muted_until: null });
            return result;
        },
    });

    defineTool(server, {
        name: "wa_mark_chat_unread",
        title: "Mark chat unread",
        description: "Mark a chat as unread.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.markChatUnread(ctx.resolveClient(), chatId);
            const conv = await inboxConversation(chatId);
            if (conv) await patchConversation(conv.id, { unread_count: Math.max(1, conv.unread_count) }).catch(() => null);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_mark_chat_seen",
        title: "Mark chat seen",
        description: "Mark a chat as read. The other side gets read receipts.",
        scope: "write",
        sends: true,
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.markChatSeen(ctx.resolveClient(), chatId);
            const conv = await inboxConversation(chatId);
            if (conv) await markConversationRead(conv.id).catch(() => null);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_sync_history",
        title: "Sync chat history",
        description: "Ask the phone for older messages in a chat.",
        scope: "write",
        inputSchema: { chatId: z.string() },
        handler: ({ chatId }) => svc.syncHistory(ctx.resolveClient(), chatId),
    });

    defineTool(server, {
        name: "wa_clear_chat",
        title: "Clear chat messages",
        description: "Delete every message in a chat, on the phone and in the dashboard inbox. The chat stays.",
        scope: "admin",
        destructive: true,
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.clearChat(ctx.resolveClient(), chatId);
            const conv = await inboxConversation(chatId);
            if (conv) await clearConversationMessages(conv.id);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_delete_chat",
        title: "Delete chat",
        description: "Delete a whole chat, on the phone and in the dashboard inbox.",
        scope: "admin",
        destructive: true,
        inputSchema: { chatId: z.string() },
        handler: async ({ chatId }) => {
            const result = await svc.deleteChat(ctx.resolveClient(), chatId);
            const conv = await inboxConversation(chatId);
            if (conv) await deleteConversation(conv.id);
            return result;
        },
    });
};
