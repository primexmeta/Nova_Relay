import express from "express";
import type { Request, Response, NextFunction } from "express";
import cors, { type CorsOptions } from "cors";
import routes from "./routes";
import { log, getWhatsAppClient, getIsClientReady } from "./config";
import { mountMcpServer } from "./mcp";
import dbRoutes from "./routes/src/dbRoutes";
import assistantRoutes from "./assistant/routes";
import { setAssistantWhatsApp } from "./assistant/agent";
import { apiLimit } from "./config/src/rateLimit";
import { createOAuthRouter } from "./oauth";

const app = express();

// Configure CORS
// Requests carry an Authorization header, never a cookie, so no origin needs credentialed access. CORS_ORIGINS (comma
// separated) pins the browsers allowed to call this API; without it any origin may, but never with credentials.
// Browser MCP clients must be able to read the session id and the auth challenge, so those headers are exposed.
// The /.well-known documents are public metadata: any origin may read them.
const allowedOrigins = (process.env.CORS_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
const corsBase: CorsOptions = {
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH"],
    exposedHeaders: ["Mcp-Session-Id", "WWW-Authenticate", "Retry-After"],
};
app.use(cors((req, callback) => {
    if (req.url?.startsWith("/.well-known/")) return callback(null, { ...corsBase, origin: true, credentials: false });
    // OAuth token, revoke and register take no cookie, so browser MCP clients (Inspector) may call them from anywhere
    if (/^\/oauth\/(token|revoke|register)(\?|$)/.test(req.url ?? "")) return callback(null, { ...corsBase, origin: true, credentials: false });
    callback(null, allowedOrigins.length
        ? { ...corsBase, origin: allowedOrigins, credentials: true }
        : { ...corsBase, origin: true, credentials: false });
}));
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

// Rate limits: every /v1 and /mcp request per credential. The AI routes add aiLimit themselves (automationRoutes.ts).
app.use(["/v1", "/mcp"], apiLimit);

// Bodies: up to 5 MB on the API and MCP (contact uploads, flow saves); the default 100 kB elsewhere
app.use(["/v1", "/mcp"], express.json({ limit: "5mb" }));
app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
});

// Files, and the dashboard's database queries and live updates (owner session cookie)
app.use(dbRoutes);

// The dashboard's AI assistant (owner session cookie); its tools use the live WhatsApp client like MCP does
setAssistantWhatsApp(() => (getIsClientReady() ? getWhatsAppClient() : null));
app.use(assistantRoutes);

// Mount API routes
app.use("/v1", routes);

// Anything else under /v1 is a JSON 404, not Express's HTML page
app.use("/v1", (req: Request, res: Response) => {
    res.status(404).json({ error: "not_found", message: `No route ${req.method} ${req.originalUrl.split("?")[0]}` });
});

// MCP OAuth: metadata, register, authorize, token, revoke (server/oauth). Before the MCP endpoint.
app.use(createOAuthRouter());

// The one MCP endpoint, /mcp (anything under /mcp/... is a JSON 404). Tools resolve the live WhatsApp client
// only when it is ready, so MCP calls fail cleanly otherwise.
mountMcpServer(app, {
    getClient: () => (getIsClientReady() ? getWhatsAppClient() : null),
});

// Centralized error handler to keep responses consistent
app.use((err: Error & { type?: string; status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === "entity.parse.failed") {
        res.status(400).json({ error: "invalid_json", message: "The request body is not valid JSON." });
        return;
    }
    if (err.type === "entity.too.large") {
        res.status(413).json({ error: "payload_too_large", message: "The request body is too large (5 MB at most)." });
        return;
    }
    if (err.status && err.status >= 400 && err.status < 500) {
        log.warning(`Bad request: ${err.message}`);
        res.status(err.status).json({ error: "invalid_input", message: "The request could not be read. Check the body and headers." });
        return;
    }
    log.error(`Internal Server Error: ${err.message}`);
    res.status(500).json({ error: "internal", message: "Something went wrong on the server. Try again; the server log has the details." });
});

export default app;
