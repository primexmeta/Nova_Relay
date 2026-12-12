import { Router } from "express";
import type { Request, Response } from "express";
import { generateToken, log } from "../../config";
import { findWorkspaceByApiCredentials } from "../../supabase";
import { rateLimit } from "../../config/src/rateLimit";

const router = Router();

/**
 * POST /auth
 * Authenticate user with phone number and secret
 */
// the API secret is a password: 10 tries a minute per visitor and number
const authLimit = rateLimit({ windowMs: 60_000, max: 10, key: (req) => `${req.ip}|${String(req.body?.phone_number ?? "")}` });

router.post("/", authLimit, async (req: Request, res: Response) => {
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

        // The credentials identify the workspace they belong to. One message for either field being wrong,
        // so the endpoint does not reveal which phone numbers exist.
        const workspaceId = await findWorkspaceByApiCredentials(String(phone_number), String(phone_secret));
        if (!workspaceId) {
            res.status(401).json({
                error: "invalid_credentials",
                message: "Invalid phone number or secret"
            });
            return;
        }

        // Generate JWT token
        const token = generateToken({ workspaceId, phoneNumber: String(phone_number) });

        res.status(200).json({
            success: true,
            token,
            expires_in: '30m',
            token_type: 'Bearer'
        });
    } catch (error) {
        log.error("Auth error");
        res.status(500).json({ 
            error: "authentication_failed",
            message: "An error occurred during authentication"
        });
    }
});

export default router;
