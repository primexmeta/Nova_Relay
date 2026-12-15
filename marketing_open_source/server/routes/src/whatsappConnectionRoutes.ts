import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { log } from "../../config/src/logger";
import { getWhatsAppStatus, connectWhatsApp, disconnectWhatsAppSession } from "../../data/src/whatsapp/session";

// The WhatsApp number this server runs. The session itself lives in config/src/whatsapp.ts; these routes let
// the dashboard (and API callers) start it, stop it and read how it is doing.
const router = Router();

// reads only: never creates the connection row (F16)
router.get("/status", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getWhatsAppStatus());
});

router.post("/connect", ...requireAuth("admin"), async (_req: Request, res: Response) => {
    try {
        // answers straight away: scanning the QR code takes as long as the person takes
        sendResult(res, await connectWhatsApp(), 202);
    } catch (error) {
        log.error(`[WhatsApp] connect: ${error instanceof Error ? error.message : error}`);
        sendError(res, 500, "internal", "Could not start WhatsApp. The server log has the details.");
    }
});

router.post("/disconnect", ...requireAuth("admin"), async (req: Request, res: Response) => {
    const forget = req.body?.forget === true;
    // deleting the saved WhatsApp login is for the signed-in dashboard owner only (D11)
    if (forget && req.caller?.kind !== "owner") {
        sendError(res, 403, "forbidden", "forget: true (delete the WhatsApp login) is only available from the dashboard.");
        return;
    }
    sendResult(res, await disconnectWhatsAppSession({ forgetLogin: forget }));
});

export default router;
