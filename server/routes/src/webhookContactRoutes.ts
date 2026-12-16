import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendResult } from "../../config/src/apiResult";
import { listWebhookContacts, addWebhookContact, updateWebhookContact, deleteWebhookContact } from "../../data/src/webhook/webhookContacts";

// /v1/webhook-contacts: numbers whose incoming messages are forwarded to the external webhook.
// The webhook URL and password stay dashboard-only (D11).

const router = Router();

/** GET /webhook-contacts: newest first. */
router.get("/", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await listWebhookContacts());
});

/** POST /webhook-contacts  Body: { username, contact_number } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await addWebhookContact({ username: req.body?.username, contact_number: req.body?.contact_number }), 201);
});

/** PATCH /webhook-contacts/:id  Body: any of username, contact_number, is_active */
router.patch("/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const { username, contact_number, is_active } = req.body ?? {};
    sendResult(res, await updateWebhookContact(String(req.params.id), { username, contact_number, is_active }));
});

/** DELETE /webhook-contacts/:id  Cannot be undone. */
router.delete("/:id", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await deleteWebhookContact(String(req.params.id)));
});

export default router;
