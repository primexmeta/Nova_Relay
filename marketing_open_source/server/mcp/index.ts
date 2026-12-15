// MCP (Model Context Protocol) for Marketing AI: one server with every tool, at one URL (/mcp) over HTTP with
// OAuth sign-in, and over stdio for the local owner (server/mcp/stdio.ts). Tools are sorted into groups and
// levels (read, create, edit, delete) by lib/mcp/catalogue.ts; each connected app gets only the tools ticked for it.

export { buildMcpServer, MCP_SERVER_NAME, MCP_SERVER_VERSION } from "./src/server";
export type { BuildMcpServerOptions } from "./src/server";
export { mountMcpServer } from "./src/transport";
export type { MountMcpServerOptions } from "./src/transport";
export { mcpAuth } from "./src/auth";
export type { McpContext } from "./src/helpers";
export * as whatsappService from "./src/whatsappService";
