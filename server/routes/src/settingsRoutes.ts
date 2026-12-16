import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { getSendingSettings, updateSendingSettings, getLogGroups, setLogGroups, getSystemBranding, getAiSettings } from "../../data/src/settings/settings";

// Settings under /v1/settings. Reads need "read", saves need "admin". Secrets are never part of any answer (D11):
// the public API key, the outgoing webhook URL and password, AI keys.

const router = Router();

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/** GET /settings/whatsapp  campaign and API send limits, breaks, cooldowns */
router.get("/whatsapp", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getSendingSettings());
});

/** PUT /settings/whatsapp  Body: { campaign?: {...}, api?: {...} }; fields left out keep their value */
router.put("/whatsapp", ...requireAuth("admin"), async (req: Request, res: Response) => {
    const body = req.body;
    if (!isObj(body) || (body.campaign !== undefined && !isObj(body.campaign)) || (body.api !== undefined && !isObj(body.api))) {
        return sendError(res, 400, "invalid_input", "Body must be { campaign?: {...}, api?: {...} }");
    }
    sendResult(res, await updateSendingSettings({ campaign: body.campaign as never, api: body.api as never }));
});

/** GET /settings/log-groups */
router.get("/log-groups", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getLogGroups());
});

/** PUT /settings/log-groups  Body: { campaign_logs?: string[] | null, api_logs?: string[] | null } */
router.put("/log-groups", ...requireAuth("admin"), async (req: Request, res: Response) => {
    const body = req.body;
    const okList = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && v.every((x) => typeof x === "string"));
    if (!isObj(body) || !okList(body.campaign_logs) || !okList(body.api_logs)) {
        return sendError(res, 400, "invalid_input", "Body must be { campaign_logs?: string[], api_logs?: string[] }");
    }
    sendResult(res, await setLogGroups({ campaign_logs: body.campaign_logs as string[] | null | undefined, api_logs: body.api_logs as string[] | null | undefined }));
});

/** GET /settings/system  company name and branding (never the webhook URL or password) */
router.get("/system", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getSystemBranding());
});

/** GET /settings/ai  configured or not, models, key hints (never a key) */
router.get("/ai", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getAiSettings());
});

export default router;
