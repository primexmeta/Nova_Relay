import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool, type McpContext } from "../helpers";
import { listConversations, getInboxConversation, listConversationMessages, searchConversationMessages } from "../../../data/src/inbox/readInbox";
import { startConversation, updateConversation, importChats } from "../../../data/src/inbox/conversationActions";

/**
 * Dashboard inbox tools (wa_conversations / wa_messages): what the inbox page shows, read from the database.
 * Nothing here sends a message. T89-T95.
 */
export const registerInboxTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_list_conversations",
        title: "List inbox conversations",
        description:
            "The dashboard inbox chat list, newest activity first, with unread counts, labels and last message. Filter by unread, archived, favorite, pinned, groups, blocked, label, open/closed status or a search on name, phone or chat id.",
        scope: "read",
        inputSchema: {
            unread: z.boolean().optional().describe("true = only chats with unread messages"),
            archived: z.boolean().optional().describe("true = archived only, false = not archived; leave out for both"),
            favorite: z.boolean().optional(),
            pinned: z.boolean().optional(),
            is_group: z.boolean().optional(),
            blocked: z.boolean().optional(),
            label: z.string().max(40).optional().describe("A dashboard list name"),
            status: z.enum(["open", "closed"]).optional(),
            search: z.string().max(100).optional(),
            limit: z.number().int().min(1).max(500).optional().describe("Default 50"),
            offset: z.number().int().min(0).optional(),
        },
        handler: (args) => listConversations(args),
    });

    defineTool(server, {
        name: "wa_get_conversation",
        title: "Get an inbox conversation",
        description: "One inbox conversation by its id or its WhatsApp chat id (e.g. 9198…@c.us, 1203…@g.us).",
        scope: "read",
        inputSchema: { conversation_id: z.string().min(1).describe("Conversation id or WhatsApp chat id") },
        handler: ({ conversation_id }) => getInboxConversation(conversation_id),
    });

    defineTool(server, {
        name: "wa_list_conversation_messages",
        title: "List a conversation's messages",
        description:
            "Messages of one inbox conversation, oldest first within the page. Without a cursor: the newest messages. Pass next_before from the answer as `before` to go further back, or next_after as `after` to go forward.",
        scope: "read",
        inputSchema: {
            conversation_id: z.string().min(1).describe("Conversation id or WhatsApp chat id"),
            before: z.string().optional().describe("Message id or ISO time: older messages"),
            after: z.string().optional().describe("Message id or ISO time: newer messages"),
            limit: z.number().int().min(1).max(200).optional().describe("Default 50"),
        },
        handler: ({ conversation_id, ...opts }) => listConversationMessages(conversation_id, opts),
    });

    defineTool(server, {
        name: "wa_search_conversation_messages",
        title: "Search inbox messages",
        description: "Search stored inbox messages across all chats (or one): by text, media (photos, videos, files, voice notes) or starred. Newest first.",
        scope: "read",
        inputSchema: {
            q: z.string().max(200).optional().describe("Words to find; needed for kind text"),
            kind: z.enum(["text", "media", "starred"]).optional().describe("Default text"),
            media_type: z.enum(["image", "video", "audio", "document", "sticker"]).optional(),
            conversation_id: z.string().optional().describe("Only this conversation (id or chat id)"),
            limit: z.number().int().min(1).max(200).optional(),
        },
        handler: (args) => searchConversationMessages(args),
    });

    defineTool(server, {
        name: "wa_start_conversation",
        title: "Start an inbox conversation",
        description: "Find or create an inbox conversation with a phone number (or a WhatsApp id), so a message can be sent to it next. Nothing is sent.",
        scope: "write",
        inputSchema: {
            phone: z.string().max(30).optional().describe("Phone number with country code, any format"),
            name: z.string().max(120).optional().describe("Your own name for the contact"),
            chat_id: z.string().max(40).optional().describe("Instead of phone: digits@c.us or digits@lid"),
        },
        handler: async ({ phone, name, chat_id }) => {
            let client = null;
            try {
                client = chat_id ? ctx.resolveClient() : null;
            } catch {
                client = null; // not connected: the conversation is still created, without a fresh name and photo
            }
            return startConversation({ phone, name, chat_id }, client);
        },
    });

    defineTool(server, {
        name: "wa_update_conversation",
        title: "Update an inbox conversation",
        description: "Rename a conversation (your own name for the contact), open or close it, or set its dashboard lists (replaces the current lists). Nothing is sent.",
        scope: "write",
        inputSchema: {
            conversation_id: z.string().min(1),
            name: z.string().max(120).nullable().optional().describe("Empty string or null clears your name"),
            status: z.enum(["open", "closed"]).optional(),
            labels: z.array(z.string().max(40)).max(20).optional().describe("Replaces the conversation's dashboard lists"),
        },
        handler: async ({ conversation_id, ...patch }) => {
            const conv = await getInboxConversation(conversation_id);
            if (conv.error !== undefined) return conv;
            return updateConversation(String(conv.data.id), patch);
        },
    });

    defineTool(server, {
        name: "wa_import_chats",
        title: "Import chats into the inbox",
        description:
            "Copy the phone's chats into the dashboard inbox (name, last message, unread count, pinned, archived, muted). Files, names and photos fill in afterwards. Nothing is sent.",
        scope: "write",
        inputSchema: {},
        handler: () => importChats(ctx.resolveClient()),
    });
};
