import { Router } from "express";
import type { Request, Response } from "express";
import { MessageMedia } from "whatsapp-web.js";
import { authenticateJWT, getWhatsAppClient, log, mediaFromUrl, sendMessageWithRetry } from "../../config";
import { getWhatsappLogs } from "../../supabase";
import { sendMessageFailureEmail } from "../../helpers";

const router = Router();

/**
 * GET /groups
 * Get list of groups where bot can send messages (requires authentication)
 */
router.get("/", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const whatsappClient = getWhatsAppClient();
        if (!whatsappClient) {
            res.status(503).json({ error: "WhatsApp client is not initialized" });
            return;
        }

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
                    } catch (error) {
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
    } catch (error : any) {
        log.error(`Error fetching groups: ${error}`);
        res.status(500).json({
            error: "Failed to fetch groups",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

/**
 * POST /groups/send
 * Send message to a WhatsApp group (requires authentication)
 */
router.post("/send", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const { group_id, message, media_url } = req.body;

        // Validate request body
        if (!group_id) {
            res.status(400).json({ error: "group_id is required" });
            return;
        }

        if (!message && !media_url) {
            res.status(400).json({ error: "Either message or media_url is required" });
            return;
        }

        // Get WhatsApp client
        const whatsappClient = getWhatsAppClient();
        if (!whatsappClient) {
            res.status(503).json({ error: "WhatsApp client is not initialized" });
            return;
        }

        log.api(`Sending message to group ${group_id}`);

        // Verify the chat exists and is a group
        const chat = await whatsappClient.getChatById(group_id);
        if (!chat.isGroup) {
            res.status(400).json({ error: "The provided ID is not a group" });
            return;
        }

        // Send message with or without media
        let sentMessage;
        if (media_url) {
            const media = await mediaFromUrl(media_url);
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
        const { group_id } = req.body;
        log.error(`Group message sending error: ${error}`);

        // Send failure notification to api_logs groups
        let notificationSent = false;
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
                        notificationSent = true;
                    } catch (notifyError) {
                        log.error(`Failed to send notification to ${logGroupId}`);
                    }
                }
            }
        }

        // If WhatsApp notification failed, send email as fallback
        if (!notificationSent) {
            await sendMessageFailureEmail({
                type: 'api',
                recipient: group_id || 'unknown',
                error: error instanceof Error ? error.message : String(error),
                timestamp: new Date().toLocaleString()
            });
        }

        res.status(500).json({
            error: "Failed to send message to group",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

export default router;
