import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as svc from "../whatsappService";
import { defineTool, fail, type McpContext } from "../helpers";
import { getMessageByWaId, removeMessage, setMessageDeleted, setMessageEdited, setMessageReaction, setMessageStarred } from "../../../inbox";
import { errResult } from "../../../config/src/apiResult";
import { chatIdOfMessage, checkImmediateSend, isMessage, liveMessage, recordSent, waIdOf } from "./whatsappShared";

/** WhatsApp only allows edits this long after sending. */
const EDIT_WINDOW_SECONDS = 15 * 60;

/** Star or unstar the message in the dashboard inbox too. Never throws. */
const mirrorStar = async (waMessageId: string, starred: boolean): Promise<void> => {
    const row = await getMessageByWaId(waMessageId).catch(() => null);
    if (row) await setMessageStarred(row.id, starred).catch(() => null);
};

/** Per-message tools: look up, search, react, reply, forward, edit, delete, star, info. */
export const registerMessageTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_get_message",
        title: "Get message",
        description: "Fetch one message by its WhatsApp id.",
        scope: "read",
        inputSchema: { messageId: z.string() },
        handler: ({ messageId }) => svc.getMessage(ctx.resolveClient(), messageId),
    });

    defineTool(server, {
        name: "wa_search_messages",
        title: "Search messages",
        description: "Search message text in all chats, or in one chat. Paged.",
        scope: "read",
        inputSchema: {
            query: z.string(),
            chatId: z.string().optional(),
            limit: z.number().int().positive().max(200).optional(),
            page: z.number().int().nonnegative().optional(),
        },
        handler: ({ query, chatId, limit, page }) => svc.searchMessages(ctx.resolveClient(), query, chatId, limit, page),
    });

    defineTool(server, {
        name: "wa_get_message_info",
        title: "Get message delivery info",
        description: "Delivered and read times for a message you sent.",
        scope: "read",
        inputSchema: { messageId: z.string() },
        handler: ({ messageId }) => svc.getMessageInfo(ctx.resolveClient(), messageId),
    });

    defineTool(server, {
        name: "wa_get_message_reactions",
        title: "Get message reactions",
        description: "List the reactions on a message.",
        scope: "read",
        inputSchema: { messageId: z.string() },
        handler: ({ messageId }) => svc.getMessageReactions(ctx.resolveClient(), messageId),
    });

    defineTool(server, {
        name: "wa_react_to_message",
        title: "React to message",
        description: "React to a message with an emoji. An empty string removes your reaction. Shown in the dashboard inbox too.",
        scope: "write",
        sends: true,
        inputSchema: { messageId: z.string(), reaction: z.string().max(16) },
        handler: async ({ messageId, reaction }) => {
            const result = await svc.reactToMessage(ctx.resolveClient(), messageId, reaction);
            await setMessageReaction(messageId, "me", reaction).catch(() => null);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_reply_to_message",
        title: "Reply to message",
        description: "Send a text reply that quotes a message. Goes out at once; skips opted-out people; shared limit of 20 immediate sends a minute.",
        scope: "write",
        sends: true,
        inputSchema: { messageId: z.string(), content: z.string().min(1).max(4096) },
        handler: async ({ messageId, content }) => {
            const client = ctx.resolveClient();
            const msg = await liveMessage(client, messageId);
            if (!isMessage(msg)) return msg;
            const chatId = chatIdOfMessage(msg);
            const refused = await checkImmediateSend(chatId);
            if (refused) return refused;
            const sent = await msg.reply(content);
            await recordSent(chatId, sent, content, {
                quote: { waId: waIdOf(msg), body: msg.body || null, type: msg.type ?? null, fromMe: !!msg.fromMe },
            });
            return svc.mapMessage(sent);
        },
    });

    defineTool(server, {
        name: "wa_forward_message",
        title: "Forward message",
        description: "Forward a message to another chat (one you have messaged before). Goes out at once; skips opted-out people; shared immediate-send limit.",
        scope: "write",
        sends: true,
        inputSchema: { messageId: z.string(), toChatId: z.string() },
        handler: async ({ messageId, toChatId }) => {
            const client = ctx.resolveClient();
            const msg = await liveMessage(client, messageId);
            if (!isMessage(msg)) return msg;
            const refused = await checkImmediateSend(toChatId);
            if (refused) return refused;
            await msg.forward(toChatId);
            // the forwarded copy reaches the inbox through WhatsApp's own message_create event
            return { messageId, toChatId, forwarded: true };
        },
    });

    defineTool(server, {
        name: "wa_edit_message",
        title: "Edit message",
        description: "Change the text of a message you sent, within 15 minutes of sending. Shown in the dashboard inbox too.",
        scope: "write",
        sends: true,
        inputSchema: { messageId: z.string(), content: z.string().min(1).max(4096) },
        handler: async ({ messageId, content }) => {
            const msg = await liveMessage(ctx.resolveClient(), messageId);
            if (!isMessage(msg)) return msg;
            if (!msg.fromMe) return errResult("invalid_input", "Only your own messages can be edited.");
            if (msg.timestamp && Date.now() / 1000 - msg.timestamp > EDIT_WINDOW_SECONDS) {
                return errResult("invalid_input", "WhatsApp only allows editing for 15 minutes after sending.");
            }
            const edited = await msg.edit(content);
            if (!edited) return errResult("conflict", "WhatsApp did not accept the edit.");
            await setMessageEdited(messageId, content).catch(() => null);
            return svc.mapMessage(edited);
        },
    });

    // Not marked destructive: confirm is only needed when deleting for everyone.
    defineTool(server, {
        name: "wa_delete_message",
        title: "Delete message",
        description:
            "Delete a message, here and in the dashboard inbox. everyone=true deletes it for every participant too, cannot be undone, and needs confirm: true.",
        scope: "admin",
        inputSchema: {
            messageId: z.string(),
            everyone: z.boolean().optional(),
            confirm: z.boolean().optional().describe("Must be true when everyone is true. This cannot be undone."),
        },
        handler: async ({ messageId, everyone, confirm }) => {
            if (everyone && confirm !== true) {
                return fail("Deleting for everyone cannot be undone. Call wa_delete_message again with confirm: true to go ahead.");
            }
            const result = await svc.deleteMessage(ctx.resolveClient(), messageId, everyone);
            if (everyone) await setMessageDeleted(messageId).catch(() => null);
            else {
                const row = await getMessageByWaId(messageId).catch(() => null);
                if (row) await removeMessage(row.id);
            }
            return result;
        },
    });

    defineTool(server, {
        name: "wa_star_message",
        title: "Star message",
        description: "Star a message.",
        scope: "write",
        inputSchema: { messageId: z.string() },
        handler: async ({ messageId }) => {
            const result = await svc.starMessage(ctx.resolveClient(), messageId);
            await mirrorStar(messageId, true);
            return result;
        },
    });

    defineTool(server, {
        name: "wa_unstar_message",
        title: "Unstar message",
        description: "Remove the star from a message.",
        scope: "write",
        inputSchema: { messageId: z.string() },
        handler: async ({ messageId }) => {
            const result = await svc.unstarMessage(ctx.resolveClient(), messageId);
            await mirrorStar(messageId, false);
            return result;
        },
    });
};
