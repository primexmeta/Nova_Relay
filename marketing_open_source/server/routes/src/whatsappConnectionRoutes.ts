import { Router } from "express";
import type { Request, Response } from "express";
import {
    authenticateJWT,
    requireWorkspaceAdmin,
    requireWorkspaceId,
    startWhatsAppClient,
    disconnectWhatsApp,
    getSessionStatus,
    getIsClientReady,
    getCurrentQR,
    log,
} from "../../config";
import { ensureConnection } from "../../supabase";

// The workspace's own WhatsApp number: one workspace, one number. The session itself lives in
// config/src/whatsapp.ts; these routes let the dashboard start it, stop it and read how it is doing.
const router = Router();

router.get("/status", authenticateJWT, async (_req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId();
    const connection = await ensureConnection(workspaceId);
    res.json({
        status: getSessionStatus(),
        ready: getIsClientReady(),
        has_qr: getCurrentQR() !== null,
        phone_number: connection.phone_number,
        detail: connection.status_detail,
    });
});

router.post("/connect", authenticateJWT, requireWorkspaceAdmin, async (_req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId();
    try {
        await ensureConnection(workspaceId);
        // answer straight away: scanning the QR code takes as long as the person takes
        startWhatsAppClient(workspaceId).catch((e) => log.error(`WhatsApp connect failed: ${e instanceof Error ? e.message : String(e)}`));
        res.status(202).json({ success: true, status: getSessionStatus() });
    } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : "Could not start WhatsApp" });
    }
});

router.post("/disconnect", authenticateJWT, requireWorkspaceAdmin, async (req: Request, res: Response) => {
    const workspaceId = requireWorkspaceId();
    await disconnectWhatsApp(workspaceId, { deleteLogin: req.body?.forget === true });
    res.json({ success: true });
});

export default router;
