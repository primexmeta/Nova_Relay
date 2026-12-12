import { randomUUID } from "crypto";
import type { Express, Request, Response, NextFunction } from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Client } from "whatsapp-web.js";
import { mcpAuth } from "./auth";
import { log } from "../../config/src/logger";
import { MCP_SERVERS, type McpServerDef } from "./registry";

type AuthMiddleware = (req: Request, res: Response, next: NextFunction) => void;

interface MountEndpointOptions {
    path: string;
    buildServer: () => McpServer;
    authenticate: AuthMiddleware;
}

/**
 * Mount a single Streamable-HTTP MCP server at `path`.
 *
 * Stateful sessions: an `initialize` POST (no session id) spins up a transport +
 * server bound to a generated `mcp-session-id`; later requests carry that
 * header. GET drives the server→client SSE stream, DELETE terminates a session.
 */
const mountMcpEndpoint = (app: Express, { path, buildServer, authenticate }: MountEndpointOptions): void => {
    const transports = new Map<string, StreamableHTTPServerTransport>();
    // which workspace opened each session: a session id must never be usable from another workspace
    const sessionWorkspace = new Map<string, string>();
    const foreign = (sid: string | undefined, res: Response) => {
        const owner = sid ? sessionWorkspace.get(sid) : undefined;
        return Boolean(owner && res.locals.workspaceId && owner !== res.locals.workspaceId);
    };

    const handleSessionRequest = async (req: Request, res: Response): Promise<void> => {
        const sessionId = req.headers["mcp-session-id"] as string | undefined;
        const transport = sessionId ? transports.get(sessionId) : undefined;
        if (!transport || foreign(sessionId, res)) {
            res.status(400).send("Invalid or missing session ID");
            return;
        }
        await transport.handleRequest(req, res);
    };

    app.post(path, authenticate, async (req: Request, res: Response): Promise<void> => {
        try {
            const sessionId = req.headers["mcp-session-id"] as string | undefined;
            let transport: StreamableHTTPServerTransport | undefined = sessionId
                ? transports.get(sessionId)
                : undefined;
            if (transport && foreign(sessionId, res)) transport = undefined;

            if (!transport && !sessionId && isInitializeRequest(req.body)) {
                transport = new StreamableHTTPServerTransport({
                    sessionIdGenerator: () => randomUUID(),
                    onsessioninitialized: (sid) => {
                        transports.set(sid, transport!);
                        if (res.locals.workspaceId) sessionWorkspace.set(sid, res.locals.workspaceId);
                        log.api(`MCP session initialized (${path}): ${sid}`);
                    },
                });
                transport.onclose = () => {
                    const sid = transport!.sessionId;
                    if (sid && transports.has(sid)) {
                        transports.delete(sid);
                        sessionWorkspace.delete(sid);
                        log.api(`MCP session closed (${path}): ${sid}`);
                    }
                };
                const server = buildServer();
                await server.connect(transport);
            } else if (!transport) {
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

    app.get(path, authenticate, handleSessionRequest);
    app.delete(path, authenticate, handleSessionRequest);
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

    log.api(`MCP suite mounted: ${servers.map((s) => `${basePath}/${s.name}`).join(", ")}`);
};
