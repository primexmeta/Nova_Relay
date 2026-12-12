import { Router } from "express";
import type { Request, Response } from "express";
import { log, runInWorkspace } from "../../config";
import { findWorkspaceByMetaPhoneNumberId, findWorkspaceByMetaVerifyToken } from "../../supabase";
import { loadMetaConfig } from "../../channels";
import { makeDeduper, parseMetaWebhook, verifySignature } from "../../channels/meta/webhook";
import { processMetaIncoming } from "../../helpers/src/whatsappAutomationProcessor";
import { recordMetaStatuses } from "../../inbox";

// Meta Cloud API webhook — /v1/meta/webhook. No JWT: Meta calls it directly.
//   GET  = subscription verification (hub.verify_token must equal the saved verify token)
//   POST = events; the signature is checked when an app secret is saved. app.ts gives
//          this path the raw body so the HMAC can be computed on the exact bytes.

const router = Router();
const isNew = makeDeduper();

router.get("/", async (req: Request, res: Response) => {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];
    // One URL serves every workspace; the verify token each one saved tells us which is subscribing.
    const workspaceId = typeof token === "string" ? await findWorkspaceByMetaVerifyToken(token) : null;
    if (mode === "subscribe" && workspaceId && typeof challenge === "string") {
        log.success("[meta] Webhook verified");
        res.status(200).send(challenge);
        return;
    }
    res.status(403).json({ error: "Verification failed — check the verify token in the Meta API connection dialog" });
});

router.post("/", async (req: Request, res: Response) => {
    const raw: Buffer | string = Buffer.isBuffer(req.body) ? req.body : typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});

    let body: unknown;
    try {
        body = typeof raw === "string" ? JSON.parse(raw) : JSON.parse(raw.toString("utf8"));
    } catch {
        res.status(400).json({ error: "Invalid JSON" });
        return;
    }

    // The payload names the Meta phone number it is for; that picks the workspace. The signature is then
    // checked against THAT workspace's app secret, so one workspace cannot forge events into another.
    const parsed = parseMetaWebhook(body);
    const workspaceId = parsed.phoneNumberId ? await findWorkspaceByMetaPhoneNumberId(parsed.phoneNumberId) : null;
    if (!workspaceId) {
        // Not a number any workspace connected. 200 so Meta does not keep retrying.
        log.info(`[meta] Ignoring webhook for unknown phone_number_id ${parsed.phoneNumberId ?? "(none)"}`);
        res.status(200).json({ success: true });
        return;
    }

    await runInWorkspace(workspaceId, async () => {
        const cfg = await loadMetaConfig(true);
        // An unsigned webhook is anyone's: the phone number id that picks the workspace is not a secret. Without the app
        // secret saved for this workspace its events are refused rather than trusted.
        if (!cfg.app_secret) {
            log.error("[meta] Webhook refused: no app secret is saved for this workspace (Meta API connection dialog)");
            res.status(401).json({ error: "Save the Meta app secret to receive webhooks" });
            return;
        }
        if (!verifySignature(cfg.app_secret, raw, req.header("x-hub-signature-256"))) {
            log.error("[meta] Webhook signature mismatch — check the app secret");
            res.status(401).json({ error: "Invalid signature" });
            return;
        }

        // Meta retries unless it gets a 200 quickly — answer first, work after.
        res.status(200).json({ success: true });

        if (parsed.statuses.length) recordMetaStatuses(parsed.statuses).catch((e) => log.error(`[meta] statuses: ${e instanceof Error ? e.message : e}`));
        for (const msg of parsed.messages) {
            if (!isNew(`${workspaceId}:${msg.id}`)) continue;
            log.info(`[meta] Incoming ${msg.kind} from ${msg.chatId}`);
            processMetaIncoming(msg).catch((e) => log.error(`[meta] ${e instanceof Error ? e.message : e}`));
        }
    });
});

export default router;
