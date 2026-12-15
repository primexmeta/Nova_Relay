#!/usr/bin/env -S npx tsx
/**
 * stdio ↔ HTTP MCP bridge.
 * ------------------------
 * Lets any stdio-based MCP client (Claude Code, Cursor, Claude Desktop) plug
 * into this backend's MCP suite the same way any stdio MCP server is added — via a
 * `command`/`args` entry — without the client needing native HTTP-MCP support.
 *
 * It connects to the running backend's HTTP MCP endpoint (`/mcp/<server>`) and
 * transparently forwards `tools/list` and `tools/call` over stdio. This also
 * means the WhatsApp server keeps using the single live Puppeteer session in the
 * backend instead of trying to start its own.
 *
 * Usage:
 *   npm run --silent mcp:stdio -- <server> # e.g. whatsapp
 *
 * Env:
 *   MCP_BACKEND_URL   Base URL of the backend (default http://localhost:3000)
 *   MCP_API_KEY       Sent as `x-api-key` (or use MCP_BEARER_TOKEN for a JWT)
 *   MCP_BEARER_TOKEN  Sent as `Authorization: Bearer <token>` (alternative auth)
 *
 * NOTE: stdout is the MCP channel — all diagnostics go to stderr only.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ListToolsRequestSchema, CallToolRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const serverName = process.argv[2] ?? "whatsapp";
const backendUrl = (process.env.MCP_BACKEND_URL ?? "http://localhost:3000").replace(/\/+$/, "");
const apiKey = process.env.MCP_API_KEY;
const bearer = process.env.MCP_BEARER_TOKEN;

const headers: Record<string, string> = {};
if (bearer) headers["Authorization"] = `Bearer ${bearer}`;
else if (apiKey) headers["x-api-key"] = apiKey;

const main = async (): Promise<void> => {
    const endpoint = `${backendUrl}/mcp/${serverName}`;
    console.error(`[mcp-bridge] connecting to ${endpoint} …`);

    const remote = new Client({ name: `${serverName}-stdio-bridge`, version: "1.0.0" });
    const httpTransport = new StreamableHTTPClientTransport(new URL(endpoint), {
        requestInit: { headers },
    });
    await remote.connect(httpTransport);
    console.error(`[mcp-bridge] connected to ${serverName} MCP server`);

    const local = new Server(
        { name: `marketing-ai-${serverName}`, version: "1.0.0" },
        { capabilities: { tools: {} } }
    );

    // Forward tool discovery and invocation straight through to the backend.
    local.setRequestHandler(ListToolsRequestSchema, async () => remote.listTools());
    local.setRequestHandler(CallToolRequestSchema, async (request) => remote.callTool(request.params));

    await local.connect(new StdioServerTransport());
    console.error(`[mcp-bridge] stdio bridge ready for "${serverName}"`);

    const shutdown = async () => {
        await Promise.allSettled([local.close(), remote.close()]);
        process.exit(0);
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
};

main().catch((error) => {
    console.error(`[mcp-bridge] fatal: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
});
