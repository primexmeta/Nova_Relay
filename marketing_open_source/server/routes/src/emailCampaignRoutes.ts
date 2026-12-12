import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";
import { authenticateJWT, log } from "../../config";
import {
    getEmailAudiences,
    getEmailAudienceById,
    upsertEmailContacts,
    type EmailContactInput,
} from "../../supabase";

const router = Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmailContacts(rawContacts: any[]): EmailContactInput[] {
    if (!Array.isArray(rawContacts) || rawContacts.length === 0) {
        throw new Error("Contacts payload must be a non-empty array");
    }

    const deduped = new Map<string, EmailContactInput>();

    rawContacts.forEach((row, index) => {
        const email = (row.email ?? "").trim().toLowerCase();
        if (!email) throw new Error(`Row ${index + 1}: email is required`);
        if (!EMAIL_REGEX.test(email)) throw new Error(`Row ${index + 1}: invalid email format`);

        deduped.set(email, {
            email,
            company_name: row.company_name?.trim() ?? null,
            company_url: (row.website_link ?? row.company_url)?.trim() ?? null,
            phone_number: row.phone_number?.trim() ?? null,
        });
    });

    return Array.from(deduped.values());
}

/**
 * GET /email-campaigns/audiences
 * List all email audiences.
 */
router.get("/audiences", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        const audiences = await getEmailAudiences();
        res.json({ success: true, count: audiences.length, audiences });
    } catch (error) {
        log.error("Error fetching email audiences");
        res.status(500).json({
            error: "Failed to fetch email audiences",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

/**
 * POST /email-campaigns/audiences/upload-contacts
 * Upload contacts (JSON body or JSON file) to an email audience.
 * Body: { audiences: { id: string }, contacts: [...] }
 * OR multipart form with "file" field (JSON file) and "audiences" field.
 */
router.post(
    "/audiences/upload-contacts",
    authenticateJWT,
    upload.single("file"),
    async (req: Request, res: Response) => {
        try {
            const audienceInput = req.body.audiences ?? req.body.audience ?? null;

            if (!audienceInput || typeof audienceInput !== "object" || !audienceInput.id) {
                res.status(400).json({ error: "audiences object with id is required" });
                return;
            }

            const audienceId = (audienceInput.id ?? "").trim();
            if (!audienceId) {
                res.status(400).json({ error: "audiences.id is required" });
                return;
            }

            // Parse contacts from file or body
            let rawContacts: any[];
            if ((req as any).file) {
                const text = (req as any).file.buffer.toString("utf-8");
                rawContacts = JSON.parse(text);
            } else if (Array.isArray(req.body?.contacts)) {
                rawContacts = req.body.contacts;
            } else if (Array.isArray(req.body)) {
                rawContacts = req.body;
            } else {
                res.status(400).json({
                    error: 'Provide contacts as JSON file ("file") or as an array under "contacts"',
                });
                return;
            }

            const contacts = normalizeEmailContacts(rawContacts);

            const audience = await getEmailAudienceById(audienceId);
            if (!audience) {
                res.status(400).json({ error: "audience id not found" });
                return;
            }

            const saved = await upsertEmailContacts(contacts, audience.id);

            log.success(`Uploaded ${saved.length} email contacts to audience ${audience.name}`);

            res.status(201).json({
                success: true,
                audience: { id: audience.id, name: audience.name },
                received: contacts.length,
                saved: saved.length,
                contacts: saved,
            });
        } catch (error) {
            const msg = error instanceof Error ? error.message : "Unknown error";
            const status = msg.startsWith("Row") ? 400 : 500;
            log.error(`Error uploading email contacts: ${msg}`);
            res.status(status).json({ error: msg });
        }
    }
);

export default router;
