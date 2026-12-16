// What the dashboard in the browser needs from the database, on the same port as everything else:
//   GET  /files/<bucket>/<path>   uploaded and downloaded files (public by unguessable URL, like a public bucket)
//   POST /api/db                  run one query chain built in the browser (lib/db/remote.ts), owner only
//   GET  /api/realtime?tables=a,b row changes as Server-Sent Events, owner only

import fs from "node:fs";
import path from "node:path";
import { Router, type Request, type Response } from "express";
import { getDriver, dbEvents, type ChangeEvent } from "../../../lib/db";
import { fileForUrl } from "../../../lib/db/files";
import { run, type QuerySpec } from "../../../lib/db/query";
import { tableByName, viewByName } from "../../../lib/db/schema";
import { liveSessionFromCookieHeader, sessionIsLive } from "../../../lib/auth/session-store";

const router = Router();

// The browser may read every table except the owner's password hash and saved credentials, and change only what the owner could change
// before (the server writes the inbox, the connection state and the audit logs).
const HIDDEN = new Set(["app_owner", "credentials", "ai_model_choices",
    // MCP OAuth: token hashes, client secrets and grants never reach the browser (server/oauth)
    "oauth_clients", "oauth_authorization_requests", "oauth_grants", "oauth_authorization_codes", "oauth_tokens"]);
const READ_ONLY = new Set(["whatsapp_connections", "wa_conversations", "wa_messages", "ai_interaction_log", "mcp_tool_log"]);

const MIME: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", ico: "image/x-icon",
    mp4: "video/mp4", "3gp": "video/3gpp", webm: "video/webm", ogg: "audio/ogg", oga: "audio/ogg", opus: "audio/ogg", mp3: "audio/mpeg",
    m4a: "audio/mp4", aac: "audio/aac", amr: "audio/amr", wav: "audio/wav", pdf: "application/pdf", txt: "text/plain; charset=utf-8",
    csv: "text/csv; charset=utf-8", json: "application/json",
};

router.get(/^\/files\/.+/, (req: Request, res: Response) => {
    const file = fileForUrl(req.path);
    if (!file || !fs.existsSync(file)) {
        res.status(404).end();
        return;
    }
    const ext = path.extname(file).slice(1).toLowerCase();
    const type = MIME[ext] ?? "application/octet-stream";
    res.setHeader("Content-Type", type);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    // never let an uploaded file run as a page on this origin
    if (!/^(image\/(?!svg)|video\/|audio\/)/.test(type)) res.setHeader("Content-Disposition", "attachment");
    if (type === "image/svg+xml") res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'");
    res.sendFile(file);
});

const owner = async (req: Request, res: Response) => {
    const s = await liveSessionFromCookieHeader(req.headers.cookie);
    if (!s) res.status(401).json({ data: null, error: { message: "Unauthorized", code: "401", details: null, hint: null }, count: null });
    return s;
};

router.post("/api/db", async (req: Request, res: Response) => {
    if (!(await owner(req, res))) return;
    const spec = req.body as QuerySpec;
    if (!spec || typeof spec.table !== "string" || !Array.isArray(spec.where) || !Array.isArray(spec.order)) {
        res.status(400).json({ data: null, error: { message: "bad query", code: "PGRST100", details: null, hint: null }, count: null });
        return;
    }
    if (HIDDEN.has(spec.table) || !(tableByName.has(spec.table) || viewByName.has(spec.table))) {
        res.status(404).json({ data: null, error: { message: `relation "${spec.table}" does not exist`, code: "42P01", details: null, hint: null }, count: null });
        return;
    }
    if (spec.action !== "select" && READ_ONLY.has(spec.table)) {
        res.status(403).json({ data: null, error: { message: `${spec.table} is read-only from the browser`, code: "42501", details: null, hint: null }, count: null });
        return;
    }
    res.json(await run(spec, getDriver));
});

router.get("/api/realtime", async (req: Request, res: Response) => {
    const session = await owner(req, res);
    if (!session) return;
    const tables = new Set(String(req.query.tables ?? "").split(",").filter((t) => t && !HIDDEN.has(t)));
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.write(": connected\n\n");
    const onChange = (e: ChangeEvent) => {
        if (tables.has(e.table)) res.write(`data: ${JSON.stringify(e)}\n\n`);
    };
    dbEvents.on("change", onChange);
    // the heartbeat also re-checks the session, so a browser signed out from elsewhere stops getting changes
    const beat = setInterval(async () => {
        if (await sessionIsLive(session)) res.write(": ping\n\n");
        else res.end();
    }, 25_000);
    req.on("close", () => {
        clearInterval(beat);
        dbEvents.off("change", onChange);
    });
});

export default router;
