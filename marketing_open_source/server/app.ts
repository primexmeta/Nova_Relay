import express from "express";
import type { Request, Response, NextFunction } from "express";
import cors from "cors";
import routes from "./routes";
import { log, getWhatsAppClient, getIsClientReady } from "./config";
import { mountMcpServers } from "./mcp";
import dbRoutes from "./routes/src/dbRoutes";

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

app.use(express.json());

app.get("/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
});

// Files, and the dashboard's database queries and live updates (owner session cookie)
app.use(dbRoutes);

// Mount API routes
app.use("/v1", routes);

// Mount the MCP (Model Context Protocol) suite — one server per registry entry
// at /mcp/<name> (e.g. /mcp/whatsapp), plus discovery at /mcp. Tools resolve the
// live WhatsApp client only when it is ready, so MCP calls fail cleanly otherwise.
mountMcpServers(app, {
    getClient: () => (getIsClientReady() ? getWhatsAppClient() : null),
});

// Centralized error handler to keep responses consistent
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    log.error(`Internal Server Error: ${err.message}`);
    res.status(500).json({ error: "Internal Server Error" });
});

export default app;
