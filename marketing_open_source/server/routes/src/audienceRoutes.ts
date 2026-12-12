import { Router } from "express";
import type { Request, Response } from "express";
import { authenticateJWT, log } from "../../config";
import { getAllAudiences, insertMultipleContacts } from "../../supabase";

const router = Router();

/**
 * GET /audience
 * Get all audiences (requires authentication)
 */
router.get("/", authenticateJWT, async (req: Request, res: Response) => {
    try {
        log.api("Fetching all audiences");

        const audiences = await getAllAudiences();

        log.success(`Retrieved ${audiences.length} audience(s)`);

        res.json({
            success: true,
            count: audiences.length,
            audiences: audiences
        });
    } catch (error) {
        log.error("Error fetching audiences");
        res.status(500).json({
            error: "Failed to fetch audiences",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

/**
 * POST /audience/upload-contacts
 * Upload contacts to an audience (requires authentication)
 */
router.post("/upload-contacts", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const { audiences, contacts } = req.body;

        // Validate request body
        if (!audiences || !audiences.id) {
            res.status(400).json({ error: "audiences.id is required" });
            return;
        }

        if (!contacts || !Array.isArray(contacts) || contacts.length === 0) {
            res.status(400).json({ error: "contacts array is required and must not be empty" });
            return;
        }

        // Validate each contact has phone_number
        for (const contact of contacts) {
            if (!contact.phone_number) {
                res.status(400).json({ error: "All contacts must have phone_number" });
                return;
            }
        }

        log.api(`Uploading ${contacts.length} contact(s) to audience ${audiences.id}`);

        // Prepare contacts with audience_id
        const contactsWithAudience = contacts.map(contact => ({
            phone_number: contact.phone_number,
            name: contact.name,
            company_name: contact.company_name,
            audience_id: audiences.id,
            source: "api_upload"
        }));

        // Insert contacts
        const result = await insertMultipleContacts(contactsWithAudience);

        log.success(`Uploaded ${result.success.length} contact(s), ${result.failed.length} failed`);

        res.json({
            success: true,
            total: contacts.length,
            uploaded: result.success.length,
            failed: result.failed.length,
            contacts: result.success,
            errors: result.failed
        });
    } catch (error) {
        log.error("Error uploading contacts");
        res.status(500).json({
            error: "Failed to upload contacts",
            details: error instanceof Error ? error.message : "Unknown error"
        });
    }
});

export default router;
