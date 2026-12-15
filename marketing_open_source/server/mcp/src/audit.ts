import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { insertMcpToolLog } from "../../data";

const argKeysOf = (args: unknown): string[] =>
    args && typeof args === "object" ? Object.keys(args as Record<string, unknown>) : [];

const previewOf = (args: unknown): string => {
    try {
        return JSON.stringify(args).slice(0, 1000);
    } catch {
        return "";
    }
};

/**
 * Patch a McpServer so every tool registered *afterwards* logs each invocation
 * to the `mcp_tool_log` audit table (fire-and-forget; never disrupts the call).
 * Must be applied BEFORE the tools are registered.
 */
export const enableAudit = (server: McpServer, serverKey: string): McpServer => {
    const original = server.registerTool.bind(server) as (...a: any[]) => any;
    (server as any).registerTool = (name: string, config: any, handler: (...a: any[]) => any) => {
        const wrapped = async (...handlerArgs: any[]) => {
            const args = handlerArgs[0];
            const start = Date.now();
            try {
                const result = await handler(...handlerArgs);
                void insertMcpToolLog({
                    server: serverKey,
                    tool: name,
                    status: result?.isError ? "error" : "success",
                    arg_keys: argKeysOf(args),
                    args_preview: previewOf(args),
                    error_message: result?.isError ? result?.content?.[0]?.text ?? undefined : undefined,
                    latency_ms: Date.now() - start,
                });
                return result;
            } catch (error) {
                void insertMcpToolLog({
                    server: serverKey,
                    tool: name,
                    status: "error",
                    arg_keys: argKeysOf(args),
                    args_preview: previewOf(args),
                    error_message: error instanceof Error ? error.message : String(error),
                    latency_ms: Date.now() - start,
                });
                throw error;
            }
        };
        return original(name, config, wrapped);
    };
    return server;
};
