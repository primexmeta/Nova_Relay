import { Router } from "express";
import type { Request, Response } from "express";
import { addSSEClient, removeSSEClient, getCurrentQR, getIsClientReady, getSessionStatus, authenticateJWTOrQuery, log } from "../../config";

const router = Router();

/**
 * SSE endpoint for QR code streaming. Needs a token (header or ?token=).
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

    // Send where the session is right now, so a page opened mid-way does not wait for the next QR refresh.
    const status = getSessionStatus();
    const qr = getCurrentQR();
    const initial =
        status === "ready" ? { type: "ready", message: "WhatsApp is connected" }
        : status === "authenticated" ? { type: "authenticated", message: "Linking your phone" }
        : qr ? { type: "qr", qr, message: "Waiting for QR code scan" }
        : status === "initializing" ? { type: "initializing", message: "Starting WhatsApp" }
        : { type: "disconnected", message: "WhatsApp is not running" };
    res.write(`data: ${JSON.stringify(initial)}\n\n`);

    // Add this client to the WhatsApp session's listeners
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
