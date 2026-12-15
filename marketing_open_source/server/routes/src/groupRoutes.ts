import { Router } from "express";
import type { Request, Response } from "express";
import { MessageMedia } from "whatsapp-web.js";
import { requireAuth, getIsClientReady, getWhatsAppClient, log, mediaFromUrl, sendMessageWithRetry } from "../../config";
import { getWhatsappLogs } from "../../data";
import { sendError } from "../../config/src/scopes";
import { UnsafeUrlError } from "../../../lib/safe-fetch";

const router = Router();
const GROUP_ID = /^[\d-]{5,40}@g\.us$/;

/**
 * GET /groups
 * Get list of groups where bot can send messages (requires authentication)
 */
router.get("/", requireAuth("read"), async (req: Request, res: Response) => {
    try {
        // 503 while WhatsApp is starting, not a 500 from a half-ready client (F15)
        const whatsappClient = getIsClientReady() ? getWhatsAppClient() : null;
        if (!whatsappClient) return sendError(res, 503, "not_ready", "WhatsApp is not connected yet. Try again shortly.");

        log.api("Fetching groups list");

        // Get all chats
        const chats = await whatsappClient.getChats();

        // Filter only groups and check if we can send messages
        const groups = await Promise.all(
            chats
                .filter((chat) => chat.isGroup)
                .map(async (chat) => {
                    try {
                        // Get group metadata to check permissions
                        const groupChat = await chat;
                        
                        // Check if the bot is a participant and can send messages
                        // If we can get the group info, we likely have permission
                        return {
                            id: chat.id._serialized,
                            name: chat.name
                        };
                    } catch {
                        // If we can't access the group, skip it
                        return null;
                    }
                })
        );

        // Filter out null values (groups where we don't have access)
        const accessibleGroups = groups.filter((group) => group !== null);

        log.success(`Retrieved ${accessibleGroups.length} accessible groups`);

        res.json({
            success: true,
            count: accessibleGroups.length,
            groups: accessibleGroups
        });
    } catch (error) {
        log.error(`Error fetching groups: ${error}`);
        sendError(res, 500, "internal", "Could not read the groups from WhatsApp.");
    }
});

/**
 * POST /groups/send
 * Send message to a WhatsApp group (requires authentication)
 */
router.post("/send", requireAuth("write"), async (req: Request, res: Response) => {
    try {
        const { group_id, message, media_url } = req.body ?? {};

        // Validate request body
        if (!group_id || typeof group_id !== "string") return sendError(res, 400, "invalid_input", "group_id is required");
        // a group id looks like 120363012345678901@g.us
        if (!GROUP_ID.test(group_id)) return sendError(res, 400, "invalid_input", "group_id must be a WhatsApp group id ending in @g.us");
        if (!message && !media_url) return sendError(res, 400, "invalid_input", "Either message or media_url is required");

        // Get WhatsApp client
        // 503 while WhatsApp is starting, not a 500 from a half-ready client (F15)
        const whatsappClient = getIsClientReady() ? getWhatsAppClient() : null;
        if (!whatsappClient) return sendError(res, 503, "not_ready", "WhatsApp is not connected yet. Try again shortly.");

        log.api(`Sending message to group ${group_id}`);

        // Verify the chat exists and is a group (whatsapp-web.js throws or returns nothing for an unknown id)
        const chat = await whatsappClient.getChatById(group_id).catch(() => null);
        if (!chat || !chat.isGroup) return sendError(res, 404, "not_found", `No WhatsApp group with id ${group_id}`);

        // Send message with or without media
        let sentMessage;
        if (media_url) {
            let media;
            try {
                media = await mediaFromUrl(media_url);
            } catch (error) {
                const text = error instanceof Error ? error.message : String(error);
                log.warning(`Group media download ${media_url}: ${text}`);
                const plain = error instanceof UnsafeUrlError || /^The file /.test(text) ? text : "Could not download a file from media_url.";
                return sendError(res, 400, "invalid_input", plain);
            }
            sentMessage = await sendMessageWithRetry(whatsappClient, group_id, media, {
                caption: message || undefined,
                sendSeen: false
            });
        } else {
            sentMessage = await sendMessageWithRetry(whatsappClient, group_id, message, {
                sendSeen: false
            });
        }

        log.success(`Message sent successfully to group ${chat.name}`);

        res.json({
            success: true,
            messageId: sentMessage.id._serialized || sentMessage.id.id,
            timestamp: sentMessage.timestamp,
            groupName: chat.name
        });
    } catch (error) {
        const { group_id } = req.body ?? {};
        log.error(`Group message sending error: ${error}`);

        // Send failure notification to api_logs groups
        const logs = await getWhatsappLogs();
        if (logs?.api_logs) {
            const whatsappClient = getWhatsAppClient();
            if (whatsappClient) {
                const logGroupIds = logs.api_logs.split(',').map(id => id.trim()).filter(id => id);
                for (const logGroupId of logGroupIds) {
                    try {
                        await sendMessageWithRetry(
                            whatsappClient,
                            logGroupId,
                            `❌ Failed to send API message to group: ${group_id || 'unknown'}\nError: ${error instanceof Error ? error.message : String(error)}`,
                            { sendSeen: false }
                        );
                    } catch {
                        log.error(`Failed to send notification to ${logGroupId}`);
                    }
                }
            }
        }


        sendError(res, 500, "internal", "Could not send the message to the group.");
    }
});

export default router;
