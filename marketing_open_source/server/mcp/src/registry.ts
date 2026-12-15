import type { Client } from "whatsapp-web.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    buildMcpServer,
    buildAnalyticsMcpServer,
    buildCrmMcpServer,
    buildAutomationMcpServer,
    buildAllMcpServer,
} from "./server";

/**
 * Dependencies available to every MCP server builder. Add more here as new MCP servers are introduced.
 */
export interface McpServerDeps {
    /** Returns the live, ready WhatsApp client, or null when unavailable. */
    getClient: () => Client | null;
}

/**
 * A single MCP server in the suite. Each entry is mounted independently at
 * `${basePath}/${name}` over HTTP and can also be served over stdio via the
 * bridge (src/mcp/stdio.ts), so the suite is integrable anywhere — Claude Code,
 * Cursor, Claude Desktop — the same way any HTTP MCP server is.
 */
export interface McpServerDef {
    /** URL slug + identifier, e.g. "whatsapp". */
    name: string;
    /** Human-readable title. */
    title: string;
    /** One-line description. */
    description: string;
    /** Builds a fresh MCP server instance. */
    build: (deps: McpServerDeps) => McpServer;
}

/**
 * The registry of MCP servers: WhatsApp, analytics, CRM and automation.
 * New servers slot in here.
 */
export const MCP_SERVERS: McpServerDef[] = [
    {
        name: "whatsapp",
        title: "WhatsApp",
        description:
            "WhatsApp contacts, chats, messages, group admin, rich content, labels, presence and session tools.",
        build: ({ getClient }) => buildMcpServer({ getClient }),
    },
    {
        name: "analytics",
        title: "Analytics",
        description: "Send limits, automation replies, campaign sending log, AI calls, cost and status, MCP audit (read-only).",
        build: () => buildAnalyticsMcpServer(),
    },
    {
        name: "crm",
        title: "CRM",
        description: "Audiences, contacts, opt-outs, templates, media, campaigns, leads, bookings, tickets, feedback, tags and webhook contacts.",
        build: () => buildCrmMcpServer(),
    },
    {
        name: "automation",
        title: "Automation",
        description: "The 21 automation cards (config, on/off, previews, send-now actions), master settings and conditional flows.",
        build: () => buildAutomationMcpServer(),
    },
    {
        name: "all",
        title: "All tools",
        description: "Every tool from the four servers above on one endpoint, for one sign-in.",
        build: ({ getClient }) => buildAllMcpServer({ getClient }),
    },
];

/** Look up a server definition by name. */
export const getMcpServerDef = (name: string): McpServerDef | undefined =>
    MCP_SERVERS.find((s) => s.name === name);
