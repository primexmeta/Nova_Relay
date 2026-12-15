import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import {
    listLeads,
    setLeadStatus,
    listBookingRequests,
    setBookingRequestStatus,
    listSupportTickets,
    setSupportTicketStatus,
    listFeedbackRequests,
    listConversationTags,
} from "../../data/src/automation/lists";

// The lists the automations fill. Mounted at /v1 with full paths:
// /leads, /bookings, /tickets, /feedback, /conversation-tags.

const router = Router();

const limitFrom = (req: Request, res: Response): number | null => {
    const raw = req.query.limit;
    const n = raw === undefined ? 50 : Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > 500) {
        sendError(res, 400, "invalid_input", "limit must be a whole number from 1 to 500");
        return null;
    }
    return n;
};

const q = (req: Request, name: string): string | undefined => {
    const v = req.query[name];
    return typeof v === "string" && v ? v : undefined;
};

const statusBody = (req: Request, res: Response): string | null => {
    const status = req.body?.status;
    if (typeof status !== "string" || !status) {
        sendError(res, 400, "invalid_input", "status is required");
        return null;
    }
    return status;
};

/** GET /leads?status=&limit= */
router.get("/leads", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res);
    if (limit === null) return;
    sendResult(res, await listLeads({ limit, status: q(req, "status") }));
});

/** PATCH /leads/:id  Body: { status: new | qualified | contacted | won | lost } */
router.patch("/leads/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const status = statusBody(req, res);
    if (status === null) return;
    sendResult(res, await setLeadStatus(String(req.params.id), status));
});

/** GET /bookings?status=&limit= */
router.get("/bookings", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res);
    if (limit === null) return;
    sendResult(res, await listBookingRequests({ limit, status: q(req, "status") }));
});

/** PATCH /bookings/:id  Body: { status: pending | confirmed | cancelled } */
router.patch("/bookings/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const status = statusBody(req, res);
    if (status === null) return;
    sendResult(res, await setBookingRequestStatus(String(req.params.id), status));
});

/** GET /tickets?status=&limit= */
router.get("/tickets", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res);
    if (limit === null) return;
    sendResult(res, await listSupportTickets({ limit, status: q(req, "status") }));
});

/** PATCH /tickets/:id  Body: { status: open | in_progress | resolved | closed } */
router.patch("/tickets/:id", requireAuth("write"), async (req: Request, res: Response) => {
    const status = statusBody(req, res);
    if (status === null) return;
    sendResult(res, await setSupportTicketStatus(String(req.params.id), status));
});

/** GET /feedback?status=&limit= */
router.get("/feedback", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res);
    if (limit === null) return;
    sendResult(res, await listFeedbackRequests({ limit, status: q(req, "status") }));
});

/** GET /conversation-tags?sentiment=&intent=&limit= */
router.get("/conversation-tags", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res);
    if (limit === null) return;
    sendResult(res, await listConversationTags({ limit, sentiment: q(req, "sentiment"), intent: q(req, "intent") }));
});

export default router;
