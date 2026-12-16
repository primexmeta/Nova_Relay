import { Router } from "express";
import type { Request, Response } from "express";
import { generateToken, log } from "../../config";
import { checkApiCredentials } from "../../data";
import { publicKeyFingerprint } from "../../data/src/whatsapp/apiCredentials";
import { rateLimit, recordAuthFailure, refuseIfAuthBlocked } from "../../config/src/rateLimit";

const router = Router();

/**
 * POST /auth
 * Authenticate user with phone number and secret
 */
// the API secret is a password: 10 tries a minute per visitor (by IP alone: the number is the caller's to choose), and
// wrong answers count towards the shared lock-out for API keys
const authLimit = rateLimit({ windowMs: 60_000, max: 10 });

router.post("/", authLimit, async (req: Request, res: Response) => {
    if (refuseIfAuthBlocked(req, res)) return;
    try {
        if (!req.body || typeof req.body !== 'object') {
            res.status(400).json({
                error: "invalid_request",
                message: "Invalid request body. Make sure Content-Type is application/json"
            });
            return;
        }

        const { phone_number, phone_secret } = req.body;

        // Validate request body
        if (!phone_number || !phone_secret) {
            res.status(400).json({
                error: "missing_fields",
                message: "Missing required fields: phone_number and phone_secret"
            });
            return;
        }

        // One message for either field being wrong, so the endpoint does not reveal which part was right.
        const valid = await checkApiCredentials(String(phone_number), String(phone_secret));
        if (!valid) {
            recordAuthFailure(req);
            res.status(401).json({
                error: "invalid_credentials",
                message: "Invalid phone number or secret"
            });
            return;
        }

        // Generate JWT token
        const kv = await publicKeyFingerprint();
        const token = generateToken({ phoneNumber: String(phone_number), kv: kv ?? undefined });

        res.status(200).json({
            success: true,
            token,
            expires_in: '30m',
            token_type: 'Bearer'
        });
    } catch (error) {
        log.error(`Auth error: ${error instanceof Error ? error.message : error}`);
        res.status(500).json({ error: "internal", message: "Could not check the credentials. Try again." });
    }
});

export default router;
