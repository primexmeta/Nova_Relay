import type { Client } from "whatsapp-web.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
    buildMcpServer,
    buildEmailMcpServer,
    buildSmsMcpServer,
    buildInstagramMcpServer,
    buildAnalyticsMcpServer,
    buildCrmMcpServer,
    buildAutomationMcpServer,
} from "./server";

/**
 * Dependencies available to every MCP server builder. Add more here (supabase,
 * resend, twilio, …) as new MCP servers are introduced.
 */
export interface McpServerDeps {
    /** Returns the live, ready WhatsApp client, or null when unavailable. */
    getClient: () => Client | null;
}

/**
 * A single MCP server in the suite. Each entry is mounted independently at
 * `${basePath}/${name}` over HTTP and can also be served over stdio via the
 * bridge (src/mcp/stdio.ts), so the suite is integrable anywhere — Claude Code,
 * Cursor, Claude Desktop — the same way the Supabase MCP is.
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
 * The registry of MCP servers. WhatsApp is implemented today; email, SMS,
 * analytics and CRM are planned (see MCP_PLAN.md) and slot in here.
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
        name: "email",
        title: "Email",
        description: "Email send, audiences, contacts, inbox and campaign tools (Resend).",
        build: () => buildEmailMcpServer(),
    },
    {
        name: "sms",
        title: "SMS",
        description: "SMS send, audiences, contacts, settings, stats and campaign tools (Twilio).",
        build: () => buildSmsMcpServer(),
    },
    {
        name: "insta",
        title: "Instagram",
        description: "Instagram account, media, comments, insights and direct-message tools (Meta Graph API).",
        build: () => buildInstagramMcpServer(),
    },
    {
        name: "analytics",
        title: "Analytics",
        description: "Cross-channel rate-limit/stats, auto-reply logs and automation settings (read-only).",
        build: () => buildAnalyticsMcpServer(),
    },
    {
        name: "crm",
        title: "CRM",
        description: "Unified audiences, contact upload and the cross-channel opt-out registry.",
        build: () => buildCrmMcpServer(),
    },
    {
        name: "automation",
        title: "Automation",
        description: "AI auto-reply automation config: feature toggles, prompt config and conditional flows.",
        build: () => buildAutomationMcpServer(),
    },
];

/** Look up a server definition by name. */
export const getMcpServerDef = (name: string): McpServerDef | undefined =>
    MCP_SERVERS.find((s) => s.name === name);
