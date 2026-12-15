import { z } from "zod";
import { MessageMedia } from "whatsapp-web.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { mediaFromUrl, sendMessageWithRetry } from "../../../config";
import {
    insertInboxMessage,
    isContactOptedOut,
    getRecentInboxMessages,
    updateWhatsappCampaignStatus,
} from "../../../data";
import { formatPhoneNumber, syncAndGetChatHistory, fetchConversationSummary } from "../../../helpers";
import { run, type McpContext } from "../helpers";

/**
 * WhatsApp Phase-1 tools: sending (routed through the existing outbox queue so
 * cooldown/break limits and opt-out are honoured), campaign control, and
 * inbox / conversation reads.
 */
export const registerWhatsAppMessagingTools = (server: McpServer, ctx: McpContext): void => {
    server.registerTool(
        "wa_send_text",
        {
            title: "Send WhatsApp text",
            description:
                "Queue a text message to a number. Routed through the outbox queue (respects cooldown/break limits) and skips opted-out contacts. Sends within ~1 min.",
            inputSchema: {
                phoneNumber: z.string().describe("Recipient number or JID, e.g. +919876543210 or 919876543210@c.us"),
                message: z.string().min(1),
            },
            annotations: { openWorldHint: true },
        },
        async ({ phoneNumber, message }) =>
            run(async () => {
                const chatId = formatPhoneNumber(phoneNumber);
                if (await isContactOptedOut("whatsapp", chatId)) {
                    throw new Error(`Contact ${chatId} has opted out — message not queued.`);
                }
                const row = await insertInboxMessage({
                    to_number: phoneNumber,
                    message_body: message,
                    status: "pending",
                });
                if (!row) throw new Error("Failed to queue message.");
                return {
                    queued: true,
                    messageId: row.id,
                    status: row.status,
                    note: "Queued; will send within ~1 min respecting cooldown/break limits.",
                };
            })
    );

    server.registerTool(
        "wa_send_media",
        {
            title: "Send WhatsApp media",
            description:
                "Queue a media message (image/doc/etc.) by URL with an optional caption. Routed through the outbox queue; skips opted-out contacts.",
            inputSchema: {
                phoneNumber: z.string(),
                mediaUrl: z.string().url(),
                caption: z.string().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ phoneNumber, mediaUrl, caption }) =>
            run(async () => {
                const chatId = formatPhoneNumber(phoneNumber);
                if (await isContactOptedOut("whatsapp", chatId)) {
                    throw new Error(`Contact ${chatId} has opted out — message not queued.`);
                }
                const row = await insertInboxMessage({
                    to_number: phoneNumber,
                    message_body: caption,
                    media_url: mediaUrl,
                    status: "pending",
                });
                if (!row) throw new Error("Failed to queue media message.");
                return { queued: true, messageId: row.id, status: row.status };
            })
    );

    server.registerTool(
        "wa_send_to_group",
        {
            title: "Send to WhatsApp group",
            description:
                "Send a message (optionally with media) directly to a group. Outward-facing — delivered immediately.",
            inputSchema: {
                groupId: z.string().describe("Group JID, e.g. 1203...@g.us"),
                message: z.string().optional(),
                mediaUrl: z.string().url().optional(),
            },
            annotations: { openWorldHint: true },
        },
        async ({ groupId, message, mediaUrl }) =>
            run(async () => {
                if (!message && !mediaUrl) throw new Error("Provide a message or mediaUrl.");
                const client = ctx.resolveClient();
                const chat = await client.getChatById(groupId);
                if (!chat.isGroup) throw new Error(`${groupId} is not a group.`);
                let sent;
                if (mediaUrl) {
                    const media = await mediaFromUrl(mediaUrl);
                    sent = await sendMessageWithRetry(client, groupId, media, {
                        caption: message || undefined,
                        sendSeen: false,
                    });
                } else {
                    sent = await sendMessageWithRetry(client, groupId, message, { sendSeen: false });
                }
                return { sent: true, groupId, messageId: sent.id?._serialized ?? sent.id?.id, groupName: chat.name };
            })
    );

    server.registerTool(
        "wa_set_campaign_status",
        {
            title: "Set WhatsApp campaign status",
            description: "Start (active), pause, or complete a WhatsApp campaign.",
            inputSchema: { campaignId: z.string(), status: z.enum(["active", "paused", "completed"]) },
            annotations: { openWorldHint: true },
        },
        async ({ campaignId, status }) =>
            run(async () => {
                const result = await updateWhatsappCampaignStatus(campaignId, status);
                if (!result.success) throw new Error(result.error ?? "Failed to update campaign status");
                return { campaignId, status, updated: true };
            })
    );

    server.registerTool(
        "wa_list_inbox_messages",
        {
            title: "List inbox messages",
            description:
                "List recent rows from the WhatsApp inbox/outbox table. Filter by status (e.g. 'received', 'pending', 'sent') and/or number.",
            inputSchema: {
                status: z.string().optional(),
                toNumber: z.string().optional(),
                limit: z.number().int().positive().max(200).optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ status, toNumber, limit }) =>
            run(() => getRecentInboxMessages({ status, toNumber, limit }))
    );

    server.registerTool(
        "wa_get_conversation_history",
        {
            title: "Get conversation history",
            description: "Fetch recent message history for a chat (synced from the live session).",
            inputSchema: {
                chatId: z.string().describe("Chat JID, e.g. 919876543210@c.us"),
                limit: z.number().int().positive().max(100).optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ chatId, limit }) =>
            run(async () => {
                ctx.resolveClient(); // clean error if the session is down
                return syncAndGetChatHistory(chatId, limit ?? 20);
            })
    );

    server.registerTool(
        "wa_get_conversation_summary",
        {
            title: "Get conversation summary",
            description: "Get the stored AI conversation summary for a contact, if any.",
            inputSchema: { contactNumber: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ contactNumber }) =>
            run(async () => ({ contactNumber, summary: await fetchConversationSummary(contactNumber) }))
    );
};
