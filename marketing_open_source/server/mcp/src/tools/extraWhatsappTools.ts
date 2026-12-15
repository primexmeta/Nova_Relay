import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ScheduledEvent } from "whatsapp-web.js";
import * as svc from "../whatsappService";
import { defineTool, type McpContext } from "../helpers";
import { getInboxConversation } from "../../../data/src/inbox/readInbox";
import { getConversation, patchConversation, refreshContact } from "../../../inbox";
import type { ConversationRow } from "../../../inbox";
import { errResult } from "../../../config/src/apiResult";
import { checkImmediateSend, recordSent } from "./whatsappShared";

/** The inbox row for a conversation id or WhatsApp chat id, or a not_found error. */
const conversationOf = async (idOrChatId: string): Promise<ConversationRow | { error: string; message: string }> => {
    const found = await getInboxConversation(idOrChatId);
    if (found.error !== undefined) return found;
    const row = await getConversation(String((found.data as { id: string }).id));
    return row ?? errResult("not_found", `No conversation with id ${idOrChatId}`);
};

/** T11, T20, T47, T65: group list, dashboard favorite, event invite, contact refresh. */
export const registerExtraWhatsAppTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_list_groups",
        title: "List groups",
        description: "List only the WhatsApp groups on the phone. Optionally limit the count.",
        scope: "read",
        inputSchema: { limit: z.number().int().positive().max(1000).optional() },
        handler: async ({ limit }) => {
            const groups = (await svc.listChats(ctx.resolveClient())).filter((c) => c.isGroup);
            return typeof limit === "number" ? groups.slice(0, limit) : groups;
        },
    });

    defineTool(server, {
        name: "wa_set_chat_favorite",
        title: "Favorite a chat",
        description: "Mark or unmark an inbox chat as a favorite (the dashboard star). Only the dashboard sees it.",
        scope: "write",
        inputSchema: {
            conversation_id: z.string().min(1).describe("Conversation id or WhatsApp chat id"),
            favorite: z.boolean(),
        },
        handler: async ({ conversation_id, favorite }) => {
            const conv = await conversationOf(conversation_id);
            if ("error" in conv) return conv;
            return (await patchConversation(conv.id, { favorite })) ?? errResult("internal", "Could not save the favorite");
        },
    });

    defineTool(server, {
        name: "wa_send_event",
        title: "Send event invite",
        description:
            "Send an event invite (name, start, optional end, description, location) to a chat. Goes out at once; skips opted-out people; shared immediate-send limit.",
        scope: "write",
        sends: true,
        inputSchema: {
            chatId: z.string(),
            name: z.string().min(1).max(255),
            start: z.string().describe("ISO date and time"),
            end: z.string().optional().describe("ISO date and time, after start"),
            description: z.string().max(2048).optional(),
            location: z.string().max(255).optional(),
        },
        handler: async ({ chatId, name, start, end, description, location }) => {
            const startAt = new Date(start);
            const endAt = end ? new Date(end) : undefined;
            if (Number.isNaN(startAt.getTime())) return errResult("invalid_input", "start must be a date and time");
            if (endAt && (Number.isNaN(endAt.getTime()) || endAt <= startAt)) return errResult("invalid_input", "end must be after start");
            const client = ctx.resolveClient();
            const refused = await checkImmediateSend(chatId);
            if (refused) return refused;
            // WhatsApp Web no longer makes event call links, so events go without one (same as /v1/inbox/compose)
            const event = new ScheduledEvent(name, startAt, { description, location, endTime: endAt, callType: "none", messageSecret: undefined });
            const sent = await client.sendMessage(chatId, event as never);
            const when = startAt.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
            await recordSent(chatId, sent, `📅 ${name}\n${when}${location ? `\n📍 ${location}` : ""}${description ? `\n${description}` : ""}`);
            return svc.mapMessage(sent);
        },
    });

    defineTool(server, {
        name: "wa_refresh_contact",
        title: "Refresh contact in the inbox",
        description: "Re-read a conversation's name and photo from WhatsApp into the dashboard inbox.",
        scope: "write",
        inputSchema: { conversation_id: z.string().min(1).describe("Conversation id or WhatsApp chat id") },
        handler: async ({ conversation_id }) => {
            const conv = await conversationOf(conversation_id);
            if ("error" in conv) return conv;
            await refreshContact(ctx.resolveClient(), conv, 0);
            return (await getConversation(conv.id)) ?? conv;
        },
    });
};
