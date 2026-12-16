// The AI assistant's endpoints, for the signed-in owner (session cookie), used by the dashboard's assistant panel:
//   GET  /api/assistant/status   is an AI model set up
//   POST /api/assistant/chat     { conversationId?, message }          a new message
//   POST /api/assistant/decide   { conversationId, approve: string[] } approve the listed waiting actions, decline the rest
//   POST /api/assistant/reset    { conversationId }                    forget a conversation
import { Router, type Request, type Response, type NextFunction } from "express";
import { rateLimit } from "../config/src/rateLimit";
import { liveSessionFromCookieHeader } from "../../lib/auth/session-store";
import { askAssistant, assistantStatus, decideActions, resetAssistant } from "./agent";

const router = Router();

/** Owner only. POSTs must be JSON from this site, so another site cannot make the owner's browser send them. */
const ownerOnly = async (req: Request, res: Response, next: NextFunction) => {
    if (req.method === "POST") {
        if (!req.is("application/json")) return void res.status(415).json({ error: "json_required" });
        const origin = req.headers.origin;
        const host = req.headers["x-forwarded-host"] ?? req.headers.host;
        if (origin && host && new URL(origin).host !== String(host).split(",")[0]!.trim()) return void res.status(403).json({ error: "cross_origin" });
    }
    if (!(await liveSessionFromCookieHeader(req.headers.cookie))) return void res.status(401).json({ error: "unauthorized" });
    next();
};

router.use("/api/assistant", rateLimit({ windowMs: 60_000, max: 60 }), ownerOnly);

router.get("/api/assistant/status", async (_req, res) => {
    res.json(await assistantStatus());
});

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() && v.length <= max ? v : null);

router.post("/api/assistant/chat", async (req, res) => {
    const message = str(req.body?.message, 8000);
    if (!message) return void res.status(400).json({ error: "message_required" });
    res.json(await askAssistant(str(req.body?.conversationId, 64) ?? undefined, message.trim()));
});

router.post("/api/assistant/decide", async (req, res) => {
    const id = str(req.body?.conversationId, 64);
    const approve = Array.isArray(req.body?.approve) ? (req.body.approve as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 20) : [];
    if (!id) return void res.status(400).json({ error: "conversation_required" });
    res.json(await decideActions(id, approve));
});

router.post("/api/assistant/reset", (req, res) => {
    const id = str(req.body?.conversationId, 64);
    if (id) resetAssistant(id);
    res.json({ ok: true });
});

router.use("/api/assistant", (_req, res) => void res.status(404).json({ error: "not_found" }));

export default router;
