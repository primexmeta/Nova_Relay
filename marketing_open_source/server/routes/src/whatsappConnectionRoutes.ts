import { Router } from "express";
import type { Request, Response } from "express";
import {
    authenticateJWT,
    startWhatsAppClient,
    disconnectWhatsApp,
    getSessionStatus,
    getIsClientReady,
    getCurrentQR,
    log,
} from "../../config";
import { getConnection, updateConnection } from "../../data";

// The WhatsApp number this server runs. The session itself lives in config/src/whatsapp.ts; these routes let
// the dashboard start it, stop it and read how it is doing.
const router = Router();

router.get("/status", authenticateJWT, async (_req: Request, res: Response) => {
    const connection = await getConnection();
    res.json({
        status: getSessionStatus(),
        ready: getIsClientReady(),
        has_qr: getCurrentQR() !== null,
        phone_number: connection?.phone_number ?? null,
        detail: connection?.status_detail ?? null,
    });
});

router.post("/connect", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        // remembered so the session comes back after a restart
        await updateConnection({ desired: true });
        // answer straight away: scanning the QR code takes as long as the person takes
        startWhatsAppClient().catch((e) => log.error(`WhatsApp connect failed: ${e instanceof Error ? e.message : String(e)}`));
        res.status(202).json({ success: true, status: getSessionStatus() });
    } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : "Could not start WhatsApp" });
    }
});

router.post("/disconnect", authenticateJWT, async (req: Request, res: Response) => {
    await disconnectWhatsApp({ deleteLogin: req.body?.forget === true });
    res.json({ success: true });
});

export default router;
