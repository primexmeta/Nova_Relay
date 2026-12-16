import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { listSendingLog, listAutoReplies, listAiInteractions, getAiCosts, getSendLimits, listMcpCalls, listSentMessages, listQueuedSends } from "../../data/src/logs/logs";
import { qBool, qInt, qStr } from "./queryParams";

// Logs and stats (read only), under /v1/logs. Paged with ?page= (from 1) and ?page_size= (1-200).

const router = Router();

/** page and page_size from the query, or null after answering 400 */
const paging = (req: Request, res: Response): { page?: number; page_size?: number } | null => {
    const page = qInt(req, "page");
    const page_size = qInt(req, "page_size");
    if (page === "bad" || page_size === "bad") {
        sendError(res, 400, "invalid_input", "page and page_size must be whole numbers");
        return null;
    }
    return { page, page_size };
};

/** GET /logs/sent  every message the number sent (phone, dashboard, campaigns, API, automations), newest first */
router.get("/sent", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    sendResult(res, await listSentMessages(p));
});

/** GET /logs/queue  messages the API, MCP and the assistant queued, with their status and send time */
router.get("/queue", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    sendResult(res, await listQueuedSends(p));
});

/** GET /logs/sending  ?campaign_id= &status= */
router.get("/sending", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    sendResult(res, await listSendingLog({ ...p, campaign_id: qStr(req, "campaign_id"), status: qStr(req, "status") }));
});

/** GET /logs/auto-replies  ?type=<reply_type> &contact= */
router.get("/auto-replies", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    sendResult(res, await listAutoReplies({ ...p, type: qStr(req, "type"), contact: qStr(req, "contact") }));
});

/** GET /logs/ai  ?feature= &status=success|error &contact= &full=true */
router.get("/ai", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    const full = qBool(req, "full");
    if (full === "bad") return sendError(res, 400, "invalid_input", "full must be true or false");
    const status = qStr(req, "status");
    sendResult(res, await listAiInteractions({ ...p, feature: qStr(req, "feature"), status: status as "success" | "error" | undefined, contact: qStr(req, "contact"), full }));
});

/** GET /logs/ai-costs */
router.get("/ai-costs", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getAiCosts());
});

/** GET /logs/send-limits  API and campaign sends in the current window against their limits */
router.get("/send-limits", ...requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getSendLimits());
});

/** GET /logs/mcp  ?server= &tool= &status= &caller_kind= &client_id= */
router.get("/mcp", ...requireAuth("read"), async (req: Request, res: Response) => {
    const p = paging(req, res);
    if (!p) return;
    const status = qStr(req, "status");
    sendResult(
        res,
        await listMcpCalls({
            ...p,
            server: qStr(req, "server"),
            tool: qStr(req, "tool"),
            status: status as "success" | "error" | undefined,
            caller_kind: qStr(req, "caller_kind"),
            client_id: qStr(req, "client_id"),
        })
    );
});

export default router;
