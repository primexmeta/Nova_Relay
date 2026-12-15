import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Client } from "whatsapp-web.js";
import { registerWhatsAppTools } from "./tools";
import { registerAnalyticsTools } from "./tools/analyticsTools";
import { registerCrmTools } from "./tools/crmTools";
import { registerAutomationTools } from "./tools/automationTools";
import { registerAutomationListTools } from "./tools/automationListTools";
import { enableAudit } from "./audit";
import type { McpContext } from "./helpers";

export const MCP_SERVER_NAME = "marketing-ai-whatsapp";
export const MCP_SERVER_VERSION = "1.0.0";

export interface BuildMcpServerOptions {
    /** Returns the live, ready WhatsApp client, or null when it is unavailable. */
    getClient: () => Client | null;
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
 * Build the WhatsApp MCP server. The WhatsApp client is resolved lazily per tool
 * call via `getClient`, so the same builder works in production (sharing the
 * live singleton) and in tests (injecting a fake client).
 */
export const buildMcpServer = (options: BuildMcpServerOptions): McpServer => {
    const server = new McpServer({
        name: MCP_SERVER_NAME,
        version: MCP_SERVER_VERSION,
    });
    enableAudit(server, "whatsapp");

    registerWhatsAppTools(server, whatsappContext(options));
    return server;
};

/** Build the Analytics MCP server (stats, logs, automation settings). */
export const buildAnalyticsMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-analytics", version: MCP_SERVER_VERSION });
    enableAudit(server, "analytics");
    registerAnalyticsTools(server);
    return server;
};

/** Build the CRM MCP server (audiences, contacts, opt-out registry). */
export const buildCrmMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-crm", version: MCP_SERVER_VERSION });
    enableAudit(server, "crm");
    registerCrmTools(server);
    registerAutomationListTools(server);
    return server;
};

/** Build the Automation MCP server (settings, prompt config, conditional flows). */
export const buildAutomationMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-automation", version: MCP_SERVER_VERSION });
    enableAudit(server, "automation");
    registerAutomationTools(server);
    return server;
};

/**
 * Build the all-in-one MCP server (D2): every tool from the four servers on one endpoint, so one connector is one
 * sign-in. Tool names are unique across the suite, so nothing clashes.
 */
export const buildAllMcpServer = (options: BuildMcpServerOptions): McpServer => {
    const server = new McpServer({ name: "marketing-ai-all", version: MCP_SERVER_VERSION });
    enableAudit(server, "all");
    registerWhatsAppTools(server, whatsappContext(options));
    registerAnalyticsTools(server);
    registerCrmTools(server);
    registerAutomationListTools(server);
    registerAutomationTools(server);
    return server;
};
