import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { listOutbox } from "../../data/src/whatsapp/outbox";
import { issuer } from "../../oauth/src/config";
import { buildOpenApiSpec } from "../../../lib/openapi/spec";
import { qInt, qStr } from "./queryParams";

// /v1/openapi.json, /v1/me and /v1/outbox (mounted at /v1).

const router = Router();

/** GET /openapi.json: the spec, built from lib/openapi/routes.ts. No credentials needed. */
router.get("/openapi.json", (_req: Request, res: Response) => {
    res.json(buildOpenApiSpec(issuer()));
});

/** GET /me: which credential this is and its scopes. */
router.get("/me", requireAuth("read"), (req: Request, res: Response) => {
    const c = req.caller!;
    res.json({ kind: c.kind, scopes: c.scopes, public_routes_only: c.kind === "public_key" });
});

/** GET /outbox?status=&to_number=&limit=  the send queue (POST /v1/message, MCP wa_send_text / wa_send_media) */
router.get("/outbox", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    if (limit === "bad" || (limit !== undefined && (limit < 1 || limit > 200))) return sendError(res, 400, "invalid_input", "limit must be 1-200");
    const result = await listOutbox({ status: qStr(req, "status"), toNumber: qStr(req, "to_number"), limit });
    if (result.error !== undefined) return sendResult(res, result);
    res.json({ success: true, count: result.data.length, messages: result.data });
});

export default router;
