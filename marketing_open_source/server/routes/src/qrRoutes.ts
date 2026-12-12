import { Router } from "express";
import type { Request, Response } from "express";
import { addSSEClient, removeSSEClient, getCurrentQR, getIsClientReady, authenticateJWTOrQuery, log } from "../../config";

const router = Router();

/**
 * SSE endpoint for QR code streaming. Scoped to the caller's workspace: the token (header or ?token=)
 * says whose WhatsApp session this is.
 */
router.get("/stream", authenticateJWTOrQuery, (req: Request, res: Response) => {
    log.api("New SSE client connected");

    // Set SSE headers
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // Nginx buffering OFF

    res.flushHeaders?.();

    // Send initial connection message
    res.write(": connected\n\n");

    // Add this client to the workspace's session
    addSSEClient(res);

    // Remove client when connection closes
    req.on("close", () => {
        log.api("SSE client disconnected");
        removeSSEClient(res);
        res.end();
    });
});

/**
 * Simple endpoint to check if QR is available
 */
router.get("/status", authenticateJWTOrQuery, (_req: Request, res: Response) => {
    const qr = getCurrentQR();
    const ready = getIsClientReady();
    res.json({
        hasQR: qr !== null,
        authenticated: ready,
    });
});

export default router;
