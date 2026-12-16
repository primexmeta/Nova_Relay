import { Router, type Request, type Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult } from "../../config/src/apiResult";
import { listConversations, getInboxConversation, listConversationMessages, searchConversationMessages } from "../../data/src/inbox/readInbox";
import { qBool, qInt, qStr, firstBad } from "./queryParams";

// Read side of the dashboard inbox, mounted under /v1/inbox next to inboxRoutes (which holds the POST actions).

const router = Router();

/**
 * GET /inbox/conversations
 * ?unread=true|false &archived= &favorite= &pinned= &is_group= &blocked= &label= &status=open|closed &search= &limit=1-500 &offset=
 */
router.get("/conversations", ...requireAuth("read"), async (req: Request, res: Response) => {
    const q = {
        unread: qBool(req, "unread"),
        archived: qBool(req, "archived"),
        favorite: qBool(req, "favorite"),
        pinned: qBool(req, "pinned"),
        is_group: qBool(req, "is_group"),
        blocked: qBool(req, "blocked"),
        limit: qInt(req, "limit"),
        offset: qInt(req, "offset"),
    };
    const bad = firstBad(q);
    if (bad) return sendError(res, 400, "invalid_input", `${bad} has an invalid value`);
    const status = qStr(req, "status");
    if (status && status !== "open" && status !== "closed") return sendError(res, 400, "invalid_input", "status must be open or closed");
    sendResult(
        res,
        await listConversations({
            ...(q as Record<string, boolean | number | undefined>),
            label: qStr(req, "label"),
            status: status as "open" | "closed" | undefined,
            search: qStr(req, "search"),
        })
    );
});

/** GET /inbox/conversations/:id  (row id or WhatsApp chat id) */
router.get("/conversations/:id", ...requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await getInboxConversation(String(req.params.id)));
});

/** GET /inbox/conversations/:id/messages  ?before=<message id or ISO time> | ?after=... &limit=1-200 */
router.get("/conversations/:id/messages", ...requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    if (limit === "bad") return sendError(res, 400, "invalid_input", "limit must be a whole number");
    sendResult(res, await listConversationMessages(String(req.params.id), { before: qStr(req, "before"), after: qStr(req, "after"), limit }));
});

/** GET /inbox/messages/search  ?q= &kind=text|media|starred &media_type= &conversation_id= &limit=1-200 */
router.get("/messages/search", ...requireAuth("read"), async (req: Request, res: Response) => {
    const limit = qInt(req, "limit");
    if (limit === "bad") return sendError(res, 400, "invalid_input", "limit must be a whole number");
    const kind = qStr(req, "kind");
    if (kind && !["text", "media", "starred"].includes(kind)) return sendError(res, 400, "invalid_input", "kind must be text, media or starred");
    sendResult(
        res,
        await searchConversationMessages({
            q: qStr(req, "q"),
            kind: kind as "text" | "media" | "starred" | undefined,
            media_type: qStr(req, "media_type"),
            conversation_id: qStr(req, "conversation_id"),
            limit,
        })
    );
});

export default router;
