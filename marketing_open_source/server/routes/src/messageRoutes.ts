import { Router } from "express";
import type { Request, Response } from "express";
import { authenticateJWT, log } from "../../config";
import { insertInboxMessage } from "../../supabase";

const router = Router();

/**
 * POST /message
 * Queue WhatsApp message for sending (requires authentication)
 */
router.post("/", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const { phone_number, message, media_url } = req.body;

        // Validate request body
        if (!phone_number) {
            res.status(400).json({ error: "phone_number is required" });
            return;
        }

        if (!message && !media_url) {
            res.status(400).json({ error: "Either message or media_url is required" });
            return;
        }

        log.api(`Queueing message for ${phone_number}`);

        // Insert message into inbox for processing
        const inboxMessage = await insertInboxMessage({
            to_number: phone_number,
            message_body: message,
            media_url: media_url,
            raw_data: req.body
        });

        if (!inboxMessage) {
            res.status(500).json({ error: "Failed to queue message" });
            return;
        }

        log.success(`Message queued successfully for ${phone_number}`);

        res.json({
            success: true,
            messageId: inboxMessage.id,
            status: inboxMessage.status,
            timestamp: inboxMessage.created_at
        });
    } catch (error) {
        log.error("Message queueing error");
        res.status(500).json({
            error: "Failed to queue message",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

export default router;
