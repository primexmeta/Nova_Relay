import { Router } from "express";
import type { Request, Response } from "express";
import multer from "multer";
import { authenticateJWT, log, sendSms } from "../../config";
import {
    getSmsAudiences,
    upsertSmsContacts,
    type SmsContactInput,
} from "../../supabase";

const router = Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
});

const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

function normalizeSmsContacts(rawContacts: any[]): SmsContactInput[] {
    if (!Array.isArray(rawContacts) || rawContacts.length === 0) {
        throw new Error("Contacts payload must be a non-empty array");
    }

    const deduped = new Map<string, SmsContactInput>();

    rawContacts.forEach((row, index) => {
        const phone = (row.phone_number ?? row.phone ?? "").trim();
        if (!phone) throw new Error(`Row ${index + 1}: phone_number is required`);
        if (!PHONE_REGEX.test(phone)) throw new Error(`Row ${index + 1}: invalid phone_number format`);

        deduped.set(phone, {
            phone_number: phone,
            name: row.name?.trim() ?? null,
            company_name: row.company_name?.trim() ?? null,
            source: row.source?.trim() ?? null,
            custom_fields: row.custom_fields ?? null,
        });
    });

    return Array.from(deduped.values());
}

/**
 * GET /sms/audiences
 * List all SMS audiences with contact counts.
 */
router.get("/audiences", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        const audiences = await getSmsAudiences();
        res.json({ success: true, count: audiences.length, audiences });
    } catch (error) {
        log.error("Error fetching SMS audiences");
        res.status(500).json({
            error: "Failed to fetch SMS audiences",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

/**
 * POST /sms/audiences/upload-contacts
 * Upload contacts (JSON body or JSON file) to an SMS audience.
 * Body: { audience: { id: string }, contacts: [...] }
 * OR multipart form with "file" field (JSON file) and "audience" field.
 */
router.post(
    "/audiences/upload-contacts",
    authenticateJWT,
    upload.single("file"),
    async (req: Request, res: Response) => {
        try {
            const audienceInput = req.body.audience ?? req.body.audiences ?? null;

            if (!audienceInput || typeof audienceInput !== "object" || !audienceInput.id) {
                res.status(400).json({ error: "audience object with id is required" });
                return;
            }

            const audienceId = (audienceInput.id ?? "").trim();
            if (!audienceId) {
                res.status(400).json({ error: "audience.id is required" });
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

            const contacts = normalizeSmsContacts(rawContacts);
            const saved = await upsertSmsContacts(contacts, audienceId);

            log.success(`Uploaded ${saved.length} SMS contacts to audience ${audienceId}`);

            res.status(201).json({
                success: true,
                audience: { id: audienceId },
                received: contacts.length,
                saved: saved.length,
                contacts: saved,
            });
        } catch (error) {
            log.error("Error uploading SMS contacts");
            res.status(400).json({
                error: "Failed to upload SMS contacts",
                details: error instanceof Error ? error.message : "Unknown error",
            });
        }
    }
);

/**
 * POST /sms/send
 * Send a single SMS message manually (ad-hoc, outside campaigns).
 * Body: { to: string, body: string }
 */
router.post("/send", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const { to, body } = req.body ?? {};

        if (!to || typeof to !== "string") {
            res.status(400).json({ error: "to (phone number) is required" });
            return;
        }
        if (!body || typeof body !== "string") {
            res.status(400).json({ error: "body (message text) is required" });
            return;
        }

        const phone = to.trim();
        if (!PHONE_REGEX.test(phone)) {
            res.status(400).json({ error: "Invalid phone number format. Use E.164 format e.g. +919876543210" });
            return;
        }

        const result = await sendSms(phone, body.trim());

        if (!result.success) {
            res.status(500).json({ error: "Failed to send SMS", details: result.error });
            return;
        }

        log.success(`Manual SMS sent to ${phone} (SID: ${result.sid})`);
        res.json({ success: true, sid: result.sid, to: phone });
    } catch (error) {
        log.error("Error sending manual SMS");
        res.status(500).json({
            error: "Failed to send SMS",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

export default router;
