import { randomBytes } from "node:crypto";
import { Router } from "express";
import type { NextFunction, Request, Response } from "express";
import { addSSEClient, removeSSEClient, getCurrentQR, getIsClientReady, getSessionStatus, authenticateJWT, requireAuth, log } from "../../config";
import { requireScope } from "../../config/src/scopes";
import type { RequestCaller } from "../../config/src/scopes";

const router = Router();

// F12: a browser EventSource cannot send headers, and a token in the URL ends up in logs. So the dashboard first
// asks for a stream ticket (POST /v1/qr/ticket, with its normal header), then opens /v1/qr/stream?ticket=...
// A ticket works once and only for 60 seconds.
const TICKET_TTL_MS = 60_000;
const g = globalThis as unknown as { __qrTickets?: Map<string, { expires: number; caller: RequestCaller }> };
const tickets = (g.__qrTickets ??= new Map());

const mintTicket = (caller: RequestCaller): string => {
    const now = Date.now();
    for (const [k, v] of tickets) if (v.expires <= now) tickets.delete(k);
    const ticket = randomBytes(32).toString("base64url");
    tickets.set(ticket, { expires: now + TICKET_TTL_MS, caller });
    return ticket;
};

/** Accept a one-time ?ticket=, otherwise the usual header credentials. ?token= is no longer read. */
const ticketOrHeaderAuth = (req: Request, res: Response, next: NextFunction): void => {
    const ticket = typeof req.query.ticket === "string" ? req.query.ticket : "";
    if (ticket) {
        const entry = tickets.get(ticket);
        tickets.delete(ticket);
        if (!entry || entry.expires <= Date.now()) {
            res.status(401).json({ error: "invalid_token", message: "The stream ticket is invalid, used or expired. Ask for a new one." });
            return;
        }
        req.caller = entry.caller;
        next();
        return;
    }
    authenticateJWT(req, res, () => readScope(req, res, next));
};
const readScope = requireScope("read");
/** for the OpenAPI generator: these routes need "read" */
(ticketOrHeaderAuth as { requiredScope?: string }).requiredScope = "read";

/** POST /qr/ticket: a one-time, 60-second ticket for /qr/stream or /qr/status. */
router.post("/ticket", ...requireAuth("read"), (req: Request, res: Response) => {
    res.json({ ticket: mintTicket(req.caller!), expires_in: TICKET_TTL_MS / 1000 });
});

/**
 * SSE endpoint for QR code streaming. Needs a ticket (?ticket=) or header credentials.
 */
router.get("/stream", ticketOrHeaderAuth, (req: Request, res: Response) => {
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
router.get("/status", ticketOrHeaderAuth, (_req: Request, res: Response) => {
    const qr = getCurrentQR();
    const ready = getIsClientReady();
    res.json({
        hasQR: qr !== null,
        authenticated: ready,
    });
});

export default router;
