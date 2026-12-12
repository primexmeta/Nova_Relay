import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as ig from "../instagramService";
import { storeInstagramMessages } from "../../../supabase";
import { run } from "../helpers";

/**
 * Instagram MCP tools — wraps the Meta Graph API (account, media, comments,
 * insights and DMs). Every tool returns a clean "Instagram not configured" error
 * if INSTAGRAM_ACCESS_TOKEN / INSTAGRAM_ACCOUNT_ID are unset.
 */
export const registerInstagramTools = (server: McpServer): void => {
    server.registerTool(
        "ig_get_account",
        {
            title: "Get Instagram account",
            description: "Get the connected Instagram Business account profile and counts.",
            inputSchema: { fields: z.string().optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ fields }) => run(() => ig.getAccount(fields))
    );

    server.registerTool(
        "ig_list_media",
        {
            title: "List Instagram media",
            description: "List recent media (posts) for the account.",
            inputSchema: { limit: z.number().int().positive().max(100).optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ limit }) => run(() => ig.listMedia(limit))
    );

    server.registerTool(
        "ig_get_media_comments",
        {
            title: "Get media comments",
            description: "List comments on a media object.",
            inputSchema: { mediaId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ mediaId }) => run(() => ig.getMediaComments(mediaId))
    );

    server.registerTool(
        "ig_reply_to_comment",
        {
            title: "Reply to comment",
            description: "Reply to an Instagram comment. Outward-facing — publicly visible.",
            inputSchema: { commentId: z.string(), message: z.string().min(1) },
            annotations: { openWorldHint: true },
        },
        async ({ commentId, message }) => run(() => ig.replyToComment(commentId, message))
    );

    server.registerTool(
        "ig_hide_comment",
        {
            title: "Hide/unhide comment",
            description: "Hide or unhide a comment on your media.",
            inputSchema: { commentId: z.string(), hide: z.boolean() },
            annotations: { openWorldHint: true },
        },
        async ({ commentId, hide }) => run(() => ig.hideComment(commentId, hide))
    );

    server.registerTool(
        "ig_get_insights",
        {
            title: "Get account insights",
            description: "Fetch account insights for a metric (e.g. reach, impressions, profile_views).",
            inputSchema: {
                metric: z.string().describe("Comma-separated metrics, e.g. reach,impressions"),
                period: z.enum(["day", "week", "days_28", "lifetime"]).optional(),
            },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ metric, period }) => run(() => ig.getInsights(metric, period))
    );

    server.registerTool(
        "ig_publish_photo",
        {
            title: "Publish photo",
            description:
                "Publish a photo post: creates a media container from a public image URL, then publishes it. Outward-facing.",
            inputSchema: { imageUrl: z.string().url(), caption: z.string().optional() },
            annotations: { openWorldHint: true },
        },
        async ({ imageUrl, caption }) => run(() => ig.publishPhoto(imageUrl, caption))
    );

    server.registerTool(
        "ig_list_conversations",
        {
            title: "List DM conversations",
            description: "List Instagram direct-message conversations.",
            inputSchema: { limit: z.number().int().positive().max(100).optional() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ limit }) => run(() => ig.listConversations(limit))
    );

    server.registerTool(
        "ig_get_conversation_messages",
        {
            title: "Get conversation messages",
            description: "Get the messages within a DM conversation.",
            inputSchema: { conversationId: z.string() },
            annotations: { readOnlyHint: true, openWorldHint: true },
        },
        async ({ conversationId }) => run(() => ig.getConversationMessages(conversationId))
    );

    server.registerTool(
        "ig_send_dm",
        {
            title: "Send direct message",
            description: "Send an Instagram direct message to a user (by IG-scoped recipient ID). Outward-facing.",
            inputSchema: { recipientId: z.string(), text: z.string().min(1) },
            annotations: { openWorldHint: true },
        },
        async ({ recipientId, text }) => run(() => ig.sendDirectMessage(recipientId, text))
    );

    server.registerTool(
        "ig_sync_inbox",
        {
            title: "Sync DM inbox to database",
            description:
                "Pull recent DM conversations + messages from the Graph API and upsert them into the instagram_inbox table (dedup by message ID).",
            inputSchema: { limit: z.number().int().positive().max(100).optional() },
            annotations: { openWorldHint: true },
        },
        async ({ limit }) =>
            run(async () => {
                const messages = await ig.fetchInboxMessages(limit);
                const stored = await storeInstagramMessages(messages);
                return { fetched: messages.length, stored };
            })
    );
};
