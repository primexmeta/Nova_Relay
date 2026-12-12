import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { run, type McpContext } from "../helpers";

/**
 * Message tools — wraps the unused per-message whatsapp-web.js actions
 * (lookup/search/react/reply/forward/edit/delete/star/info).
 */
export const registerMessageTools = (server: McpServer, ctx: McpContext): void => {
    server.registerTool(
        "wa_get_message",
        {
            title: "Get message",
            description: "Fetch a single message by its serialized ID.",
            inputSchema: { messageId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.getMessage(ctx.resolveClient(), messageId))
    );

    server.registerTool(
        "wa_search_messages",
        {
            title: "Search messages",
            description: "Full-text search across messages. Optionally scope to a chat and paginate.",
            inputSchema: {
                query: z.string(),
                chatId: z.string().optional(),
                limit: z.number().int().positive().max(200).optional(),
                page: z.number().int().nonnegative().optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ query, chatId, limit, page }) =>
            run(() => svc.searchMessages(ctx.resolveClient(), query, chatId, limit, page))
    );

    server.registerTool(
        "wa_get_message_info",
        {
            title: "Get message delivery info",
            description: "Get delivery/read status details for a message you sent.",
            inputSchema: { messageId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.getMessageInfo(ctx.resolveClient(), messageId))
    );

    server.registerTool(
        "wa_get_message_reactions",
        {
            title: "Get message reactions",
            description: "List the reactions on a message.",
            inputSchema: { messageId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.getMessageReactions(ctx.resolveClient(), messageId))
    );

    server.registerTool(
        "wa_react_to_message",
        {
            title: "React to message",
            description: "React to a message with an emoji. Pass an empty string to remove your reaction.",
            inputSchema: { messageId: z.string(), reaction: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId, reaction }) => run(() => svc.reactToMessage(ctx.resolveClient(), messageId, reaction))
    );

    server.registerTool(
        "wa_reply_to_message",
        {
            title: "Reply to message",
            description: "Send a text reply quoting a specific message. Outward-facing — sends to a real chat.",
            inputSchema: { messageId: z.string(), content: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId, content }) => run(() => svc.replyToMessage(ctx.resolveClient(), messageId, content))
    );

    server.registerTool(
        "wa_forward_message",
        {
            title: "Forward message",
            description: "Forward a message to another chat (must be a chat you've messaged before).",
            inputSchema: { messageId: z.string(), toChatId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId, toChatId }) => run(() => svc.forwardMessage(ctx.resolveClient(), messageId, toChatId))
    );

    server.registerTool(
        "wa_edit_message",
        {
            title: "Edit message",
            description: "Edit the text of a message you sent.",
            inputSchema: { messageId: z.string(), content: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId, content }) => run(() => svc.editMessage(ctx.resolveClient(), messageId, content))
    );

    server.registerTool(
        "wa_delete_message",
        {
            title: "Delete message",
            description: "Delete a message. Set everyone=true to delete for all participants. Irreversible.",
            inputSchema: { messageId: z.string(), everyone: z.boolean().optional() },
            annotations: { destructiveHint: true, openWorldHint: true },
        },
        async ({ messageId, everyone }) => run(() => svc.deleteMessage(ctx.resolveClient(), messageId, everyone))
    );

    server.registerTool(
        "wa_star_message",
        {
            title: "Star message",
            description: "Star a message.",
            inputSchema: { messageId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.starMessage(ctx.resolveClient(), messageId))
    );

    server.registerTool(
        "wa_unstar_message",
        {
            title: "Unstar message",
            description: "Remove the star from a message.",
            inputSchema: { messageId: z.string() },
            annotations: { openWorldHint: true },
        },
        async ({ messageId }) => run(() => svc.unstarMessage(ctx.resolveClient(), messageId))
    );
};
