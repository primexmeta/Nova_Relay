import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Client } from "whatsapp-web.js";
import { registerWhatsAppTools } from "./tools";
import { registerAnalyticsTools } from "./tools/analyticsTools";
import { registerCrmTools } from "./tools/crmTools";
import { registerAutomationTools } from "./tools/automationTools";
import { registerAutomationListTools } from "./tools/automationListTools";
import { enableAudit } from "./audit";
import type { McpContext } from "./helpers";

export const MCP_SERVER_NAME = "marketing-ai";
export const MCP_SERVER_VERSION = "1.0.0";

export interface BuildMcpServerOptions {
    /** Returns the live, ready WhatsApp client, or null when it is unavailable. */
    getClient: () => Client | null;
    /** what mcp_tool_log.server says: "mcp" (HTTP, the default) or "stdio" */
    serverKey?: "mcp" | "stdio";
}

/** Tools resolve the live WhatsApp client per call; a missing client becomes a friendly tool error. */
const whatsappContext = (options: BuildMcpServerOptions): McpContext => ({
    resolveClient: () => {
        const client = options.getClient();
        if (!client) {
            throw new Error(
                "WhatsApp client is not ready. Ensure the backend is running and the session is connected (scan the QR if needed)."
            );
        }
        return client;
    },
});

/**
 * Build the one MCP server: every tool (WhatsApp, analytics, CRM, automation lists, automation), sorted into
 * groups by lib/mcp/catalogue.ts. The WhatsApp client is resolved per tool call via `getClient`, so the same
 * builder works in production (the live singleton), over stdio (no client) and in tests (a fake client).
 */
export const buildMcpServer = (options: BuildMcpServerOptions): McpServer => {
    const server = new McpServer({ name: MCP_SERVER_NAME, version: MCP_SERVER_VERSION });
    enableAudit(server, options.serverKey ?? "mcp");
    registerWhatsAppTools(server, whatsappContext(options));
    registerAnalyticsTools(server);
    registerCrmTools(server);
    registerAutomationListTools(server);
    registerAutomationTools(server);
    return server;
};
