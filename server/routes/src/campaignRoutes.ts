import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { okResult, sendResult } from "../../config/src/apiResult";
import { getCampaignPollResults } from "../../data/src/campaigns/pollVotes";
import { qInt, qStr } from "./queryParams";
import {
    listCampaignsWithStats,
    getCampaignDetails,
    checkAudienceForCampaign,
    scheduleCampaign,
    setCampaignStatus,
    resendCampaign,
    deleteCampaign,
} from "../../data/src/campaigns/campaigns";

// /v1/campaigns. A new campaign is "scheduled"; it sends to the audience once its status is set to active.
// Opted-out and unsubscribed numbers are always skipped.

const router = Router();
const STATUSES = ["active", "inactive", "completed", "paused", "scheduled"];

/** GET /campaigns?status=&limit= */
router.get("/", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    if (limit === "bad" || (limit !== undefined && (limit < 1 || limit > 500))) return sendError(res, 400, "invalid_input", "limit must be 1-500");
    const status = qStr(req, "status");
    if (status && !STATUSES.includes(status)) return sendError(res, 400, "invalid_input", `status must be one of ${STATUSES.join(", ")}`);
    sendResult(res, await listCampaignsWithStats({ status, limit: limit ?? 50 }));
});

/** POST /campaigns/preflight  { audience_id, template_id } */
router.post("/preflight", requireAuth("read"), async (req: Request, res: Response) => {
    const { audience_id, template_id } = req.body ?? {};
    if (typeof audience_id !== "string" || typeof template_id !== "string") return sendError(res, 400, "invalid_input", "audience_id and template_id are required");
    const r = await checkAudienceForCampaign(audience_id, template_id);
    if (r.error !== undefined) return sendResult(res, r);
    const { newContactIds: _n, allContactIds: _a, ...summary } = r.data;
    res.json(summary);
});

/** GET /campaigns/:id?log_limit=  details, stats and the sending log */
/** GET /campaigns/:id/poll-results  votes on the poll the campaign sent */
router.get("/:id/poll-results", requireAuth("read"), async (req: Request, res: Response) => {
    const results = await getCampaignPollResults(String(req.params.id));
    if (!results) return sendError(res, 404, "not_found", "This campaign did not send a poll, or nobody has voted yet");
    sendResult(res, okResult(results));
});

router.get("/:id", requireAuth("read"), async (req: Request, res: Response) => {
    const logLimit = qInt(req, "log_limit");
    if (logLimit === "bad" || (logLimit !== undefined && (logLimit < 0 || logLimit > 5000))) return sendError(res, 400, "invalid_input", "log_limit must be 0-5000");
    sendResult(res, await getCampaignDetails(String(req.params.id), { logLimit: logLimit ?? 200 }));
});

/**
 * POST /campaigns  { audience_id, template_id, name?, mode?: "new"|"all", contact_ids?, delay_min_minutes?, delay_max_minutes? }
 * Sends to the whole audience (or contact_ids) once set active.
 */
router.post("/", requireAuth("write"), async (req: Request, res: Response) => {
    const b = req.body ?? {};
    if (typeof b.audience_id !== "string" || typeof b.template_id !== "string") return sendError(res, 400, "invalid_input", "audience_id and template_id are required");
    if (b.name !== undefined && (typeof b.name !== "string" || b.name.length > 200)) return sendError(res, 400, "invalid_input", "name must be a string of at most 200 characters");
    if (b.mode !== undefined && b.mode !== "new" && b.mode !== "all") return sendError(res, 400, "invalid_input", "mode must be new or all");
    if (b.contact_ids !== undefined && (!Array.isArray(b.contact_ids) || b.contact_ids.length > 50000 || b.contact_ids.some((x: unknown) => typeof x !== "string"))) {
        return sendError(res, 400, "invalid_input", "contact_ids must be a list of contact ids");
    }
    const delayMin = b.delay_min_minutes ?? 1;
    const delayMax = b.delay_max_minutes ?? Math.max(5, Number(delayMin));
    sendResult(
        res,
        await scheduleCampaign({ audienceId: b.audience_id, templateId: b.template_id, name: b.name, mode: b.mode ?? "new", contactIds: b.contact_ids, delayMin, delayMax }),
        201
    );
});

/** POST /campaigns/:id/status  { status: active|paused|completed|inactive }; active starts or resumes sending */
router.post("/:id/status", requireAuth("write"), async (req: Request, res: Response) => {
    const status = req.body?.status;
    if (!["active", "paused", "completed", "inactive"].includes(status)) return sendError(res, 400, "invalid_input", "status must be active, paused, completed or inactive");
    sendResult(res, await setCampaignStatus(String(req.params.id), status));
});

/** POST /campaigns/:id/resend  { name? }  a new scheduled campaign to every subscribed contact */
router.post("/:id/resend", requireAuth("write"), async (req: Request, res: Response) => {
    const name = req.body?.name;
    if (name !== undefined && typeof name !== "string") return sendError(res, 400, "invalid_input", "name must be a string");
    sendResult(res, await resendCampaign(String(req.params.id), name), 201);
});

router.delete("/:id", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await deleteCampaign(String(req.params.id)));
});

export default router;
