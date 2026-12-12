import { Router } from "express";
import type { Request, Response } from "express";
import { Webhook } from "svix";
import { env, log, fetchReceivedEmailById, runInWorkspace } from "../../config";
import { storeIncomingEmail, findWorkspaceByInboundAddress } from "../../supabase";
import { processEmailAutomation } from "../../helpers";

const router = Router();

/**
 * POST /email-campaigns/webhooks/resend
 * Receives Resend email.received webhook events.
 * Verifies svix signature when RESEND_WEBHOOK_SECRET is configured.
 * Fetches full email content from Resend API and stores it in inbox_emails.
 *
 * NOTE: This route requires raw body — mount it before express.json() middleware
 * by using express.raw() on the parent app for this path.
 */
router.post(
    "/",
    // Raw body is parsed in app.ts before reaching this handler
    async (req: Request, res: Response) => {
        log.info("Incoming Resend webhook received");

        try {
            const rawBody = req.body;

            if (!rawBody || rawBody.length === 0) {
                res.status(400).json({ error: "Empty webhook body" });
                return;
            }

            const payload = rawBody.toString("utf8");
            let event: any;

            // Without the signing secret anybody could post a forged email into a workspace's inbox. Allowed only on a
            // developer's machine (NODE_ENV=development).
            if (!env.resendWebhookSecret && process.env.NODE_ENV !== "development") {
                log.error("Resend webhook refused: RESEND_WEBHOOK_SECRET is not configured");
                res.status(503).json({ error: "Webhook signing is not configured" });
                return;
            }
            if (env.resendWebhookSecret) {
                const svixId = req.headers["svix-id"] as string;
                const svixTimestamp = req.headers["svix-timestamp"] as string;
                const svixSignature = req.headers["svix-signature"] as string;

                if (!svixId || !svixTimestamp || !svixSignature) {
                    res.status(400).json({
                        error: "Missing required Svix headers",
                        missing: {
                            "svix-id": !svixId,
                            "svix-timestamp": !svixTimestamp,
                            "svix-signature": !svixSignature,
                        },
                    });
                    return;
                }

                try {
                    const wh = new Webhook(env.resendWebhookSecret);
                    event = wh.verify(payload, {
                        "svix-id": svixId,
                        "svix-timestamp": svixTimestamp,
                        "svix-signature": svixSignature,
                    });
                    log.success("Resend webhook signature verified");
                } catch (verifyError) {
                    const msg = verifyError instanceof Error ? verifyError.message : String(verifyError);
                    log.error(`Webhook signature verification failed: ${msg}`);
                    res.status(401).json({ error: "Invalid webhook signature", message: msg });
                    return;
                }
            } else {
                log.warning("RESEND_WEBHOOK_SECRET not configured — skipping signature verification");
                try {
                    event = JSON.parse(payload);
                } catch {
                    res.status(400).json({ error: "Invalid JSON payload" });
                    return;
                }
            }

            log.info(`Webhook event type: ${event.type ?? "unknown"}`);

            if (event.type !== "email.received") {
                res.status(200).json({ message: "Event type not handled", received_type: event.type });
                return;
            }

            const webhookData = event.data;
            if (!webhookData?.email_id) {
                res.status(400).json({ error: "Missing email_id in webhook payload" });
                return;
            }

            log.info(`Processing received email: ${webhookData.email_id}`);

            // Fetch full email content (html, text, headers) from Resend API
            let fullEmailData: any;
            try {
                fullEmailData = await fetchReceivedEmailById(webhookData.email_id);
            } catch (fetchError) {
                const msg = fetchError instanceof Error ? fetchError.message : String(fetchError);
                log.warning(`Could not fetch full email content: ${msg}. Falling back to webhook data.`);
                fullEmailData = webhookData;
            }

            // Which workspace's mailbox was this sent to?
            const toField = fullEmailData?.to ?? webhookData?.to;
            const workspaceId = await findWorkspaceByInboundAddress(Array.isArray(toField) ? toField[0] : toField);
            if (!workspaceId) {
                log.warning(`Inbound email to ${JSON.stringify(toField)} matches no workspace; dropped`);
                res.status(200).json({ message: "No workspace for this address" });
                return;
            }

            await runInWorkspace(workspaceId, async () => {
                const stored = await storeIncomingEmail(fullEmailData);

                log.success(`Stored incoming email ${stored.id} from ${stored.from_email}`);

                // Run automation engine (fire-and-forget — never blocks the 200 response)
                if (stored.from_email) {
                    processEmailAutomation(
                        stored.from_email,
                        stored.subject ?? "",
                        stored.text_content ?? "",
                        stored.id   // pass id for dedup guard
                    ).catch((err) =>
                        log.error(`Email automation processor error: ${err instanceof Error ? err.message : String(err)}`)
                    );
                }

                res.status(200).json({
                    success: true,
                    message: "Email received and stored",
                    email_id: stored.id,
                });
            });
        } catch (error) {
            log.error(`Error processing Resend webhook: ${error instanceof Error ? error.message : String(error)}`);
            res.status(500).json({
                error: "Failed to process incoming email",
                details: error instanceof Error ? error.message : "Unknown error",
            });
        }
    }
);

export default router;
