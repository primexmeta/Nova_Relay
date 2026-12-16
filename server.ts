/**
 * The whole app in one Node process.
 *
 *   /v1/*, /mcp, /mcp/*, /health  -> the Express API (server/app.ts); /mcp is the one MCP URL, /mcp/* a JSON 404
 *   /oauth/*, /.well-known/oauth-* -> MCP OAuth (server/oauth)
 *   /files/*, /api/db, /api/realtime -> files and the dashboard's database access (server/routes/src/dbRoutes.ts)
 *   everything else               -> Next.js (the dashboard, /api routes, static files)
 *
 * After the server is listening it starts the background services: the database check, the WhatsApp session, the
 * campaign scheduler and the automation ticker (server/server.ts).
 */
import { createServer } from "node:http";
import { parse } from "node:url";
import dotenv from "dotenv";
import { ensureSecrets } from "./lib/secret";

// .env.local wins over .env; neither overrides variables already set in the environment.
dotenv.config({ path: ".env.local", quiet: true });
dotenv.config({ path: ".env", quiet: true });
// APP_SECRET and MCP_API_KEY: from the environment, or generated once into DATA_DIR on first run
ensureSecrets();

const API_PREFIXES = ["/v1", "/mcp", "/health", "/files", "/api/db", "/api/realtime", "/api/assistant",
    // MCP OAuth (server/oauth); the consent screen itself is the Next page /connect/consent
    "/oauth", "/.well-known/oauth-protected-resource", "/.well-known/oauth-authorization-server"];
const isApiPath = (pathname: string) =>
    API_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
// "/mcp" is both the MCP endpoint and the dashboard's MCP page: a browser page load, a Next client navigation
// (RSC header) or a server action (Next-Action header) goes to Next, everything else to the API.
const isDashboardMcpPage = (pathname: string, req: import("node:http").IncomingMessage) =>
    pathname === "/mcp" &&
    Boolean(req.headers["next-action"] || req.headers["rsc"] || (req.method === "GET" && String(req.headers.accept ?? "").includes("text/html")));

const main = async () => {
    const dev = process.env.NODE_ENV !== "production";
    const port = Number(process.env.PORT ?? 3000);
    // Listen on this machine only unless HOST says otherwise: the first visitor creates the owner account, so a fresh
    // install must not be reachable from the network. Behind a reverse proxy on the same machine, keep the default.
    // In a container or on a LAN, set HOST=0.0.0.0.
    const host = process.env.HOST?.trim() || "127.0.0.1";

    // Imported after dotenv so server/config/src/env.ts sees the loaded values.
    const { default: next } = await import("next");
    const { default: api } = await import("./server/app");
    const { startServices } = await import("./server/server");
    const { log } = await import("./server/config");

    const nextApp = next({ dev, dir: __dirname, port });
    const handleNext = nextApp.getRequestHandler();
    await nextApp.prepare();

    const server = createServer((req, res) => {
        const { pathname } = parse(req.url ?? "/");
        if (isApiPath(pathname ?? "/") && !isDashboardMcpPage(pathname ?? "/", req)) {
            api(req, res);
            return;
        }
        // the visitor's address for Next server actions (owner sign-in limit); a client cannot set it
        req.headers["x-mkt-socket-ip"] = req.socket.remoteAddress ?? "unknown";
        handleNext(req, res).catch((error: unknown) => {
            log.error(`Next request failed: ${error instanceof Error ? error.message : String(error)}`);
            if (!res.headersSent) res.statusCode = 500;
            res.end("Internal Server Error");
        });
    });

    await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => {
            server.off("error", reject);
            resolve();
        });
    }).catch((error: NodeJS.ErrnoException) => {
        const why = error.code === "EADDRINUSE" ? `port ${port} is already in use (set PORT to another port)`
            : error.code === "EACCES" ? `no permission to listen on port ${port}` : error.message;
        throw new Error(`Cannot listen on ${host}:${port}: ${why}`);
    });
    const shown = host === "0.0.0.0" || host === "::" ? "localhost" : host.includes(":") ? `[${host}]` : host;
    log.api(`App running on http://${shown}:${port} (${dev ? "development" : "production"}, listening on ${host})`);

    process.on("SIGINT", () => server.close(() => process.exit(0)));
    process.on("SIGTERM", () => server.close(() => process.exit(0)));

    const ok = await startServices();
    if (!ok) process.exit(1);
};

// Keep running through stray errors from WhatsApp/Puppeteer; log them instead.
process.on("uncaughtException", (error) => {
    console.error(`Uncaught Exception: ${error.message}`);
});
process.on("unhandledRejection", (reason) => {
    console.error(`Unhandled Rejection: ${reason instanceof Error ? reason.message : String(reason)}`);
});

main().catch((error) => {
    console.error(`Startup failed: ${error instanceof Error ? error.stack ?? error.message : String(error)}`);
    process.exit(1);
});
