import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { mediaFromUrl, sendMessageWithRetry } from "../../../config";
import { insertInboxMessage } from "../../../data";
import { formatPhoneNumber, fetchConversationSummary } from "../../../helpers";
import { getDb } from "../../../../lib/db";
import { errResult, okResult } from "../../../config/src/apiResult";
import { defineTool, type McpContext, type ToolSpec } from "../helpers";
import { isGroupId, isOptedOut, recordSent, takeSendSlot } from "./whatsappShared";
import { listOutbox } from "../../../data/src/whatsapp/outbox";

const CAMPAIGN_STATUSES = ["active", "paused", "completed"] as const;

/** Old wa_set_campaign_status, kept for one release; the real tool is crm_set_campaign_status. */
const setCampaignStatus = async (campaignId: string, status: (typeof CAMPAIGN_STATUSES)[number]) => {
    const db = getDb();
    const found = await db.from("whatsapp_campaigns").select("id").eq("id", campaignId).maybeSingle();
    if (found.error) return errResult("internal", found.error.message);
    if (!found.data) return errResult("not_found", `No campaign with id ${campaignId}`);
    const { error } = await db.from("whatsapp_campaigns").update({ status }).eq("id", campaignId);
    if (error) return errResult("internal", error.message);
    return okResult({ campaignId, status, updated: true });
};

/** Register a tool and, for one release, its old name as a hidden alias (F28). Alias calls land in mcp_tool_log under the old name. */
const withAlias = <Shape extends z.ZodRawShape>(server: McpServer, oldName: string, spec: ToolSpec<Shape>): void => {
    defineTool(server, spec);
    defineTool(server, {
        ...spec,
        name: oldName,
        hidden: true,
        description: `Old name of ${spec.name}; use that instead. ${spec.description}`,
    });
};

/** Queued sends, group sends, the outbox and conversation summaries. */
export const registerWhatsAppMessagingTools = (server: McpServer, ctx: McpContext): void => {
    defineTool(server, {
        name: "wa_send_text",
        title: "Send WhatsApp text",
        description:
            "Queue a text message to a number. Goes through the outbox queue (cooldown and break limits) and skips opted-out people. Sends within about a minute.",
        scope: "write",
        sends: true,
        inputSchema: {
            phoneNumber: z.string().describe("Number or WhatsApp id, e.g. +919876543210 or 919876543210@c.us"),
            message: z.string().min(1).max(4096),
        },
        handler: async ({ phoneNumber, message }) => {
            const chatId = formatPhoneNumber(phoneNumber);
            if (await isOptedOut(chatId)) return errResult("forbidden", `${chatId} has opted out. Nothing was queued.`);
            const row = await insertInboxMessage({ to_number: phoneNumber, message_body: message, status: "pending" });
            if (!row) return errResult("internal", "Could not queue the message.");
            return { queued: true, messageId: row.id, status: row.status, note: "Queued; sends within about a minute, keeping to the cooldown and break limits." };
        },
    });

    defineTool(server, {
        name: "wa_send_media",
        title: "Send WhatsApp media",
        description: "Queue a file (image, document and so on) by URL with an optional caption. Goes through the outbox queue; skips opted-out people.",
        scope: "write",
        sends: true,
        inputSchema: {
            phoneNumber: z.string(),
            mediaUrl: z.string().url(),
            caption: z.string().max(1024).optional(),
        },
        handler: async ({ phoneNumber, mediaUrl, caption }) => {
            const chatId = formatPhoneNumber(phoneNumber);
            if (await isOptedOut(chatId)) return errResult("forbidden", `${chatId} has opted out. Nothing was queued.`);
            const row = await insertInboxMessage({ to_number: phoneNumber, message_body: caption, media_url: mediaUrl, status: "pending" });
            if (!row) return errResult("internal", "Could not queue the media message.");
            return { queued: true, messageId: row.id, status: row.status };
        },
    });

    defineTool(server, {
        name: "wa_send_to_group",
        title: "Send to WhatsApp group",
        description: "Send a message, a file by URL, or both to a group. Goes out at once; shared limit of 20 immediate sends a minute.",
        scope: "write",
        sends: true,
        inputSchema: {
            groupId: z.string().describe("Group id, e.g. 1203...@g.us"),
            message: z.string().max(4096).optional(),
            mediaUrl: z.string().url().optional(),
        },
        handler: async ({ groupId, message, mediaUrl }) => {
            if (!message && !mediaUrl) return errResult("invalid_input", "Provide a message or mediaUrl.");
            if (!isGroupId(groupId)) return errResult("invalid_input", `${groupId} is not a group id (it should end in @g.us).`);
            const client = ctx.resolveClient();
            const chat = await client.getChatById(groupId);
            if (!chat.isGroup) return errResult("invalid_input", `${groupId} is not a group.`);
            const limited = takeSendSlot();
            if (limited) return limited;
            const sent = mediaUrl
                ? await sendMessageWithRetry(client, groupId, await mediaFromUrl(mediaUrl), { caption: message || undefined, sendSeen: false })
                : await sendMessageWithRetry(client, groupId, message, { sendSeen: false });
            // text sends are mirrored here; media reaches the inbox through WhatsApp's own message_create event
            if (!mediaUrl) await recordSent(groupId, sent, message ?? null);
            return { sent: true, groupId, messageId: sent.id?._serialized ?? sent.id?.id, groupName: chat.name };
        },
    });

    withAlias(server, "wa_list_inbox_messages", {
        name: "wa_list_outbox",
        title: "List outbox",
        description:
            "The send queue: messages from wa_send_text, wa_send_media and POST /v1/message, newest first, with their status ('pending', 'sent', 'failed'). Filter by status or number.",
        scope: "read",
        inputSchema: {
            status: z.string().optional(),
            toNumber: z.string().optional(),
            limit: z.number().int().positive().max(200).optional(),
        },
        handler: ({ status, toNumber, limit }) => listOutbox({ status, toNumber, limit }),
    });

    // Moved to the crm server as crm_set_campaign_status; the old name stays here, hidden, for one release (F28).
    defineTool(server, {
        name: "wa_set_campaign_status",
        title: "Set WhatsApp campaign status",
        description: "Old name of crm_set_campaign_status on the crm server; use that instead. Start (active), pause or complete a campaign.",
        scope: "write",
        sends: true,
        hidden: true,
        inputSchema: { campaignId: z.string(), status: z.enum(CAMPAIGN_STATUSES) },
        handler: ({ campaignId, status }) => setCampaignStatus(campaignId, status),
    });

    defineTool(server, {
        name: "wa_get_conversation_summary",
        title: "Get conversation summary",
        description: "The saved AI summary of the conversation with a contact, if there is one.",
        scope: "read",
        inputSchema: { contactNumber: z.string() },
        handler: async ({ contactNumber }) => ({ contactNumber, summary: await fetchConversationSummary(contactNumber) }),
    });
};
