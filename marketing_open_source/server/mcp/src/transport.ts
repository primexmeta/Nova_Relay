import { randomUUID } from "crypto";
import type { Express, Request, Response, NextFunction } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Client } from "whatsapp-web.js";
import { mcpAuth } from "./auth";
import { log } from "../../config/src/logger";
import { MCP_SERVERS, type McpServerDef } from "./registry";
import { hostHeaderValidation } from "@modelcontextprotocol/sdk/server/middleware/hostHeaderValidation.js";
import { issuer } from "../../oauth/src/config";

type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => void;

interface MountEndpointOptions {
    path: string;
    buildServer: () => McpServer;
    authenticate: AuthMiddleware;
}

/** A session ends after 30 minutes without a request (F19). */
export const MCP_SESSION_IDLE_MS = 30 * 60_000;

interface Session {
    transport: StreamableHTTPServerTransport;
    /** who opened it; later requests must come from the same caller */
    owner: string;
    lastSeen: number;
}

/** The identity a session is bound to: caller kind plus OAuth client and grant, when there are any. */
const ownerOf = (req: Request): string => {
    const c = req.caller;
    return c ? `${c.kind}:${c.clientId ?? ""}:${c.subject ?? ""}` : "anonymous";
};

const sessionNotFound = (res: Response): void => {
    // 404 tells an MCP client to start a new session (spec: Streamable HTTP, session management)
    res.status(404).json({ jsonrpc: "2.0", error: { code: -32001, message: "Session not found. Start a new session." }, id: null });
};

/**
 * Host names /mcp answers to (DNS-rebinding guard): the public address (APP_PUBLIC_URL), loopback, and any extra
 * names in MCP_ALLOWED_HOSTS (comma-separated, e.g. a LAN address).
 */
const allowedHosts = (): string[] => {
    const extra = (process.env.MCP_ALLOWED_HOSTS ?? "").split(",").map((h) => h.trim().toLowerCase()).filter(Boolean);
    const hosts = ["localhost", "127.0.0.1", "[::1]", ...extra];
    try {
        hosts.push(new URL(issuer()).hostname);
    } catch {
        /* no public address configured */
    }
    return [...new Set(hosts)];
};

/** hostHeaderValidation from the SDK, with the list read per request so a changed APP_PUBLIC_URL applies. */
const checkHost: AuthMiddleware = (req, res, next) => hostHeaderValidation(allowedHosts())(req, res, next);

/**
 * Mount a single Streamable-HTTP MCP server at `path`.
 *
 * Stateful sessions: an `initialize` POST (no session id) spins up a transport +
 * server bound to a generated `mcp-session-id` and to the caller who opened it;
 * later requests carry that header and must come from the same caller. GET drives
 * the server->client SSE stream, DELETE terminates a session. An unknown or someone
 * else's session gets 404; sessions idle for 30 minutes are closed.
 */
const mountMcpEndpoint = (app: Express, { path, buildServer, authenticate }: MountEndpointOptions): void => {
    const sessions = new Map<string, Session>();

    const sweep = setInterval(() => {
        const cutoff = Date.now() - MCP_SESSION_IDLE_MS;
        for (const [sid, s] of sessions) {
            if (s.lastSeen >= cutoff) continue;
            sessions.delete(sid);
            log.api(`MCP session expired (${path}): ${sid}`);
            void s.transport.close().catch(() => undefined);
        }
    }, 60_000);
    sweep.unref?.();

    /** The caller's own live session, or undefined (unknown, expired or someone else's). */
    const sessionFor = (req: Request): Session | undefined => {
        const sid = req.headers["mcp-session-id"] as string | undefined;
        const s = sid ? sessions.get(sid) : undefined;
        if (!s || s.owner !== ownerOf(req)) return undefined;
        s.lastSeen = Date.now();
        return s;
    };

    const handleSessionRequest = async (req: Request, res: Response): Promise<void> => {
        if (!req.headers["mcp-session-id"]) {
            res.status(400).json({ jsonrpc: "2.0", error: { code: -32000, message: "Bad Request: Mcp-Session-Id header is required" }, id: null });
            return;
        }
        const s = sessionFor(req);
        if (!s) return sessionNotFound(res);
        await s.transport.handleRequest(req, res);
    };

    app.post(path, checkHost, authenticate, async (req: Request, res: Response): Promise<void> => {
        try {
            const sessionId = req.headers["mcp-session-id"] as string | undefined;
            let transport: StreamableHTTPServerTransport | undefined;

            if (sessionId) {
                transport = sessionFor(req)?.transport;
                if (!transport) return sessionNotFound(res);
            } else if (isInitializeRequest(req.body)) {
                const owner = ownerOf(req);
                const created: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
                    sessionIdGenerator: () => randomUUID(),
                    onsessioninitialized: (sid) => {
                        sessions.set(sid, { transport: created, owner, lastSeen: Date.now() });
                        log.api(`MCP session initialized (${path}): ${sid}`);
                    },
                });
                created.onclose = () => {
                    const sid = created.sessionId;
                    if (sid && sessions.has(sid)) {
                        sessions.delete(sid);
                        log.api(`MCP session closed (${path}): ${sid}`);
                    }
                };
                const server = buildServer();
                await server.connect(created);
                transport = created;
            } else {
                res.status(400).json({
                    jsonrpc: "2.0",
                    error: { code: -32000, message: "Bad Request: No valid session ID provided" },
                    id: null,
                });
                return;
            }

            await transport.handleRequest(req, res, req.body);
        } catch (error) {
            log.error(`MCP request error (${path}): ${error instanceof Error ? error.message : String(error)}`);
            if (!res.headersSent) {
                res.status(500).json({
                    jsonrpc: "2.0",
                    error: { code: -32603, message: "Internal server error" },
                    id: null,
                });
            }
        }
    });

    app.get(path, checkHost, authenticate, handleSessionRequest);
    app.delete(path, checkHost, authenticate, handleSessionRequest);
};

export interface MountMcpServersOptions {
    /** Returns the live, ready WhatsApp client, or null when unavailable. */
    getClient: () => Client | null;
    /** Base path for the suite. Defaults to "/mcp". */
    basePath?: string;
    /** Override the auth guard (used by tests). Defaults to {@link mcpAuth}. */
    authenticate?: AuthMiddleware;
    /** Override which servers to mount. Defaults to the full {@link MCP_SERVERS} registry. */
    servers?: McpServerDef[];
}

/**
 * Mount the whole MCP suite on an existing Express app — one independent MCP
 * server per registry entry at `${basePath}/${name}` — plus an unauthenticated
 * discovery route at `${basePath}` listing the available servers.
 */
export const mountMcpServers = (app: Express, options: MountMcpServersOptions): void => {
    const basePath = options.basePath ?? "/mcp";
    const authenticate = options.authenticate ?? mcpAuth;
    const servers = options.servers ?? MCP_SERVERS;

    for (const def of servers) {
        mountMcpEndpoint(app, {
            path: `${basePath}/${def.name}`,
            buildServer: () => def.build({ getClient: options.getClient }),
            authenticate,
        });
    }

    // Discovery: list the mounted MCP servers and their endpoints.
    app.get(basePath, (_req: Request, res: Response) => {
        res.json({
            servers: servers.map((s) => ({
                name: s.name,
                title: s.title,
                description: s.description,
                endpoint: `${basePath}/${s.name}`,
            })),
        });
    });
    // Anything else on the bare path (a client pointed at /mcp instead of a server URL): JSON, not Express's HTML 404.
    app.all(basePath, (_req: Request, res: Response) => {
        res.status(404).json({ error: "not_found", message: `Use a server endpoint: ${servers.map((s) => `${basePath}/${s.name}`).join(", ")}` });
    });

    log.api(`MCP suite mounted: ${servers.map((s) => `${basePath}/${s.name}`).join(", ")}`);
};
