import { Router } from "express";
import type { Request, Response } from "express";
import { authenticateJWT, log, fetchReceivedEmails, fetchReceivedEmailById } from "../../config";
import {
    getEmailInboxGroupedBySender,
    getEmailsBySender,
    markEmailAsRead,
    storeIncomingEmail,
} from "../../supabase";

const router = Router();

/**
 * GET /email-campaigns/inbox
 * Get inbox emails grouped by sender.
 * Query params: to_email, limit, offset
 */
router.get("/", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const toEmail = req.query.to_email as string | undefined;
        const limit = parseInt(String(req.query.limit ?? "50"), 10);
        const offset = parseInt(String(req.query.offset ?? "0"), 10);

        const groups = await getEmailInboxGroupedBySender({ toEmail, limit, offset });

        res.json({ success: true, groups, total_groups: groups.length });
    } catch (error) {
        log.error("Error fetching email inbox");
        res.status(500).json({
            error: "Failed to fetch inbox emails",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

/**
 * GET /email-campaigns/inbox/sender/:email
 * Get all inbox emails from a specific sender address.
 */
router.get("/sender/:email", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const email = (Array.isArray(req.params.email) ? req.params.email[0] : req.params.email) ?? "";
        const limit = parseInt(String(req.query.limit ?? "50"), 10);
        const offset = parseInt(String(req.query.offset ?? "0"), 10);

        const emails = await getEmailsBySender(email, { limit, offset });

        res.json({ success: true, sender_email: req.params.email, emails, total: emails.length });
    } catch (error) {
        log.error("Error fetching emails by sender");
        res.status(500).json({
            error: "Failed to fetch emails from sender",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

/**
 * PATCH /email-campaigns/inbox/:id/read
 * Mark a specific inbox email as read.
 */
router.patch("/:id/read", authenticateJWT, async (req: Request, res: Response) => {
    try {
        const id = (Array.isArray(req.params.id) ? req.params.id[0] : req.params.id) ?? "";
        const updated = await markEmailAsRead(id);
        res.json({ success: true, email: updated });
    } catch (error) {
        log.error("Error marking email as read");
        res.status(500).json({
            error: "Failed to mark email as read",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

/**
 * POST /email-campaigns/inbox/sync
 * Pull all received emails from Resend API and store them in the database.
 */
router.post("/sync", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        log.info("Starting sync of received emails from Resend...");
        const receivedEmails = await fetchReceivedEmails({ limit: 100 });
        log.info(`Found ${receivedEmails.length} received emails from Resend`);

        let savedCount = 0;
        let skippedCount = 0;
        let errorCount = 0;

        for (const email of receivedEmails) {
            try {
                await storeIncomingEmail(email);
                savedCount++;
            } catch (emailError) {
                const msg = emailError instanceof Error ? emailError.message : String(emailError);
                if (msg.includes("duplicate") || msg.includes("unique")) {
                    skippedCount++;
                } else {
                    log.error(`Error storing email ${email.id}: ${msg}`);
                    errorCount++;
                }
            }
        }

        log.success(`Inbox sync: ${savedCount} saved, ${skippedCount} skipped, ${errorCount} errors`);

        res.json({
            success: true,
            message: "Emails synced successfully",
            stats: {
                total_fetched: receivedEmails.length,
                saved: savedCount,
                skipped: skippedCount,
                errors: errorCount,
            },
        });
    } catch (error) {
        log.error("Error syncing received emails from Resend");
        res.status(500).json({
            error: "Failed to sync received emails",
            details: error instanceof Error ? error.message : "Unknown error",
        });
    }
});

export default router;
