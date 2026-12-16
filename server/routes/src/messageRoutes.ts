import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth, log } from "../../config";
import { sendError } from "../../config/src/scopes";
import { insertInboxMessage } from "../../data";

const router = Router();

/**
 * POST /message
 * Queue WhatsApp message for sending (requires authentication)
 */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    try {
        const { phone_number, message, media_url } = req.body ?? {};

        // Validate request body
        if (!phone_number) return sendError(res, 400, "invalid_input", "phone_number is required");
        if (!message && !media_url) return sendError(res, 400, "invalid_input", "Either message or media_url is required");

        log.api(`Queueing message for ${phone_number}`);

        // Insert message into inbox for processing
        const inboxMessage = await insertInboxMessage({
            to_number: phone_number,
            message_body: message,
            media_url: media_url,
            raw_data: req.body
        });

        if (!inboxMessage) return sendError(res, 500, "internal", "Could not queue the message.");

        log.success(`Message queued successfully for ${phone_number}`);

        res.json({
            success: true,
            messageId: inboxMessage.id,
            status: inboxMessage.status,
            timestamp: inboxMessage.created_at
        });
    } catch (error) {
        log.error(`Message queueing error: ${error instanceof Error ? error.message : error}`);
        sendError(res, 500, "internal", "Could not queue the message.");
    }
});

export default router;
