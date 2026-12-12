import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { Client } from "whatsapp-web.js";
import { registerWhatsAppTools } from "./tools";
import { registerEmailTools } from "./tools/emailTools";
import { registerSmsTools } from "./tools/smsTools";
import { registerInstagramTools } from "./tools/instagramTools";
import { registerAnalyticsTools } from "./tools/analyticsTools";
import { registerCrmTools } from "./tools/crmTools";
import { registerAutomationTools } from "./tools/automationTools";
import { enableAudit } from "./audit";
import type { McpContext } from "./helpers";

export const MCP_SERVER_NAME = "marketing-ai-whatsapp";
export const MCP_SERVER_VERSION = "1.0.0";

export interface BuildMcpServerOptions {
    /** Returns the live, ready WhatsApp client, or null when it is unavailable. */
    getClient: () => Client | null;
}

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

    const ctx: McpContext = {
        resolveClient: () => {
            const client = options.getClient();
            if (!client) {
                throw new Error(
                    "WhatsApp client is not ready. Ensure the backend is running and the session is connected (scan the QR if needed)."
                );
            }
            return client;
        },
    };

    registerWhatsAppTools(server, ctx);
    return server;
};

/** Build the Email MCP server (Resend + email data-layer). */
export const buildEmailMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-email", version: MCP_SERVER_VERSION });
    enableAudit(server, "email");
    registerEmailTools(server);
    return server;
};

/** Build the SMS MCP server (Twilio + SMS data-layer). */
export const buildSmsMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-sms", version: MCP_SERVER_VERSION });
    enableAudit(server, "sms");
    registerSmsTools(server);
    return server;
};

/** Build the Instagram MCP server (Meta Graph API). */
export const buildInstagramMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-instagram", version: MCP_SERVER_VERSION });
    enableAudit(server, "insta");
    registerInstagramTools(server);
    return server;
};

/** Build the Analytics MCP server (cross-channel stats, logs, automation settings). */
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
    return server;
};

/** Build the Automation MCP server (settings, prompt config, conditional flows). */
export const buildAutomationMcpServer = (): McpServer => {
    const server = new McpServer({ name: "marketing-ai-automation", version: MCP_SERVER_VERSION });
    enableAudit(server, "automation");
    registerAutomationTools(server);
    return server;
};
