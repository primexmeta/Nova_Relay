import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpContext } from "../helpers";
import { registerContactTools } from "./contactTools";
import { registerChatTools } from "./chatTools";
import { registerMessageTools } from "./messageTools";
import { registerGroupTools } from "./groupTools";
import { registerMiscTools } from "./miscTools";
import { registerWhatsAppMessagingTools } from "./whatsappMessagingTools";
import { registerInboxTools } from "./inboxTools";
import { registerSettingsTools } from "./settingsTools";
import { registerExtraWhatsAppTools } from "./extraWhatsappTools";

/** Register every WhatsApp tool group on the given MCP server. */
export const registerWhatsAppTools = (server: McpServer, ctx: McpContext): void => {
    registerContactTools(server, ctx);
    registerChatTools(server, ctx);
    registerMessageTools(server, ctx);
    registerGroupTools(server, ctx);
    registerMiscTools(server, ctx);
    registerWhatsAppMessagingTools(server, ctx);
    registerInboxTools(server, ctx);
    registerSettingsTools(server);
    registerExtraWhatsAppTools(server, ctx);
};
