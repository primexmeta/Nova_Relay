import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth, getIsClientReady, getWhatsAppClient, log } from "../../config";
import { formatPhoneNumber } from "../../helpers";

const router = Router();

/**
 * POST /validate-number
 * Check if a phone number is registered on WhatsApp (requires authentication)
 */
router.post("/", requireAuth("read"), async (req: Request, res: Response) => {
    try {
        const { phone_number } = req.body;

        // Validate request body
        if (!phone_number) {
            res.status(400).json({ error: "phone_number is required" });
            return;
        }

        // Get WhatsApp client
        // 503 while WhatsApp is starting, not a 500 from a half-ready client (F15)
        const whatsappClient = getIsClientReady() ? getWhatsAppClient() : null;
        if (!whatsappClient) {
            res.status(503).json({ error: "not_ready", message: "WhatsApp is not connected yet. Try again shortly." });
            return;
        }

        log.api(`Validating WhatsApp number: ${phone_number}`);

        // Format phone number (remove + and format)
        const formattedNumber = formatPhoneNumber(phone_number);
        // Remove @c.us if present to get just the number
        const numberOnly = formattedNumber.replace("@c.us", "");

        // Check if number is registered on WhatsApp
        const numberId = await whatsappClient.getNumberId(numberOnly);

        if (numberId) {
            log.success(`Number ${phone_number} is registered on WhatsApp`);
            res.json({
                success: true,
                isWhatsAppNumber: true,
                phone_number: phone_number,
                whatsapp_id: numberId._serialized,
                message: "Number is registered on WhatsApp"
            });
        } else {
            log.info(`Number ${phone_number} is not on WhatsApp`);
            res.json({
                success: true,
                isWhatsAppNumber: false,
                phone_number: phone_number,
                message: "Number is not registered on WhatsApp"
            });
        }
    } catch (error) {
        log.error("Number validation error");
        res.status(500).json({
            error: "Failed to validate number",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

export default router;
