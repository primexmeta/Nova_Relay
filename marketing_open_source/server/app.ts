import express from "express";
import type { Request, Response, NextFunction } from "express";
import cors from "cors";
import routes from "./routes";
import { log, initializeSentry, getWhatsAppClient, getIsClientReady } from "./config";
import { mountMcpServers } from "./mcp";

const RESEND_WEBHOOK_PATH = "/v1/email-campaigns/webhooks/resend";
const META_WEBHOOK_PATH = "/v1/meta/webhook";

const app = express();

// Configure CORS
// Requests carry an Authorization header, never a cookie, so no origin needs credentialed access. CORS_ORIGINS (comma
// separated) pins the browsers allowed to call this API; without it any origin may, but never with credentials.
const allowedOrigins = (process.env.CORS_ORIGINS ?? "").split(",").map((o) => o.trim()).filter(Boolean);
app.use(cors({
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    ...(allowedOrigins.length ? { origin: allowedOrigins, credentials: true } : { origin: true, credentials: false }),
}));
if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);

// Use raw body parser for the Resend and Meta webhooks so their signatures can be
// verified against the exact bytes. All other routes get standard JSON parsing.
app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.path === RESEND_WEBHOOK_PATH || req.path === META_WEBHOOK_PATH) {
        express.raw({ type: "application/json", limit: "10mb" })(req, res, next);
    } else {
        express.json()(req, res, next);
    }
});

app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
});

// a route that throws on purpose, for checking Sentry: never reachable in production
if (process.env.NODE_ENV === "development") {
    app.get("/debug-sentry", function mainHandler(_req: Request, _res: Response) {
        throw new Error("My first Sentry error!");
    });
}

// Mount API routes
app.use("/v1", routes);

// Mount the MCP (Model Context Protocol) suite — one server per registry entry
// at /mcp/<name> (e.g. /mcp/whatsapp), plus discovery at /mcp. Tools resolve the
// live WhatsApp client only when it is ready, so MCP calls fail cleanly otherwise.
mountMcpServers(app, {
    getClient: () => (getIsClientReady() ? getWhatsAppClient() : null),
});

// Sentry error handler — must be after all routes
initializeSentry(app);

// Centralized error handler to keep responses consistent
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    log.error(`Internal Server Error: ${err.message}`);
    res.status(500).json({ error: "Internal Server Error" });
});

export default app;
