import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { qStr } from "./queryParams";
import { checkOptOut, markOptedOut } from "../../data/src/optOuts/optOuts";

// /v1/opt-outs: one opt-out rule (STOP replies and dashboard unsubscribes), numbers in any format.

const router = Router();

/** GET /opt-outs/check?contact=+919876543210 */
router.get("/check", requireAuth("read"), async (req: Request, res: Response) => {
    const contact = qStr(req, "contact");
    if (!contact) return sendError(res, 400, "invalid_input", "contact is required (a phone number or WhatsApp id)");
    sendResult(res, await checkOptOut(contact));
});

/** POST /opt-outs  { contact } */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    const contact = req.body?.contact;
    if (typeof contact !== "string" || !contact.trim()) return sendError(res, 400, "invalid_input", "contact is required (a phone number or WhatsApp id)");
    sendResult(res, await markOptedOut(contact), 201);
});

export default router;
