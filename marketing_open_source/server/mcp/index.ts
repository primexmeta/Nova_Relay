// MCP (Model Context Protocol) suite for the marketing AI automation backend.
//
// Multiple independent MCP servers (WhatsApp, analytics, CRM, automation) are
// mounted at /mcp/<name> over HTTP and can also be served over
// stdio via the bridge (src/mcp/stdio.ts), making the suite integrable anywhere
// — Claude Code, Cursor, Claude Desktop — the same way any HTTP MCP server is.
//
// Phase 2 focus: the WhatsApp capabilities that were previously unused
// (contacts, chats, messages, group admin, rich content, labels, presence,
// session).

export {
    buildMcpServer,
    buildAnalyticsMcpServer,
    buildCrmMcpServer,
    buildAutomationMcpServer,
    buildAllMcpServer,
    MCP_SERVER_NAME,
    MCP_SERVER_VERSION,
} from "./src/server";
export type { BuildMcpServerOptions } from "./src/server";
export { mountMcpServers } from "./src/transport";
export type { MountMcpServersOptions } from "./src/transport";
export { MCP_SERVERS, getMcpServerDef } from "./src/registry";
export type { McpServerDef, McpServerDeps } from "./src/registry";
export { mcpAuth } from "./src/auth";
export type { McpContext } from "./src/helpers";
export * as whatsappService from "./src/whatsappService";
