/* eslint-disable @typescript-eslint/no-explicit-any -- wraps the MCP SDK's registerTool and request handlers, which take loosely typed arguments */
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { insertMcpToolLog } from "../../data";
import { log } from "../../config/src/logger";
import type { RequestCaller } from "../../config/src/scopes";
import { levelOf, permissionName, toolInfo, type McpLevel } from "../../../lib/mcp/catalogue";
import { gateChange, releaseClaim } from "./limits";

// The MCP server gets enableAudit() before its tools are registered. On every call it:
//  - refuses a tool the OAuth app was not given (not ticked on its connection);
//  - checks the owner's daily limits and the 2-minute repeat guard for changes (OAuth callers only);
//  - logs the call to mcp_tool_log with the caller kind, client id, argument names and sizes (never the text).
// tools/list leaves out hidden aliases and, for an OAuth app, every tool not ticked for it.

export interface ToolPolicy {
    level: McpLevel;
    hidden?: boolean;
}

const policies = new WeakMap<McpServer, Map<string, ToolPolicy>>();
const listFiltered = new WeakSet<McpServer>();

const policyMap = (server: McpServer): Map<string, ToolPolicy> => {
    let map = policies.get(server);
    if (!map) {
        map = new Map();
        policies.set(server, map);
    }
    return map;
};

/** Called by defineTool before it registers, so the audit wrapper knows the tool's level. */
export const setToolPolicy = (server: McpServer, name: string, policy: ToolPolicy): void => {
    policyMap(server).set(name, policy);
};

const argKeysOf = (args: unknown): string[] =>
    args && typeof args === "object" ? Object.keys(args as Record<string, unknown>) : [];

/** { key: size } where size is the length of the value as JSON (strings: characters). */
const argSizesOf = (args: unknown): Record<string, number> => {
    const sizes: Record<string, number> = {};
    if (!args || typeof args !== "object") return sizes;
    for (const [k, v] of Object.entries(args as Record<string, unknown>)) {
        try {
            sizes[k] = typeof v === "string" ? v.length : (JSON.stringify(v) ?? "").length;
        } catch {
            sizes[k] = -1;
        }
    }
    return sizes;
};

const callerOf = (authInfo: AuthInfo | undefined): RequestCaller | undefined =>
    authInfo?.extra?.caller as RequestCaller | undefined;

/** Whether the caller may use a tool: an OAuth app only what is ticked on its connection; no caller (stdio, tests) everything. */
const allowed = (caller: RequestCaller | undefined, name: string): boolean =>
    caller?.kind !== "oauth" || (caller.tools ?? []).includes(permissionName(name));

/** Replace the server's tools/list handler with one that drops tools the caller may not see. */
const filterToolsList = (server: McpServer): void => {
    if (listFiltered.has(server)) return;
    const handlers = (server.server as unknown as { _requestHandlers?: Map<string, (req: unknown, extra: any) => Promise<any>> })._requestHandlers;
    const original = handlers instanceof Map ? handlers.get("tools/list") : undefined;
    if (!handlers || !original) {
        log.warning("MCP: could not filter tools/list (SDK internals changed); every tool is listed");
        listFiltered.add(server);
        return;
    }
    const map = policyMap(server);
    handlers.set("tools/list", async (request, extra) => {
        const result = await original(request, extra);
        const caller = callerOf(extra?.authInfo as AuthInfo | undefined);
        const tools = Array.isArray(result?.tools) ? result.tools : [];
        return {
            ...result,
            tools: tools.filter((t: { name: string }) => !map.get(t.name)?.hidden && allowed(caller, t.name)),
        };
    });
    listFiltered.add(server);
};

const isZodSchema = (v: unknown): boolean => !!v && typeof v === "object" && ("_zod" in v || "_def" in v);

const refusal = (text: string) => ({ content: [{ type: "text", text }], isError: true });

/**
 * Patch a McpServer so every tool registered *afterwards* is permission-checked, limited and logged.
 * Must be applied BEFORE the tools are registered. serverKey goes into mcp_tool_log.server.
 */
export const enableAudit = (server: McpServer, serverKey: "mcp" | "stdio" | "assistant" | "api"): McpServer => {
    const original = server.registerTool.bind(server) as (...a: any[]) => any;
    const map = policyMap(server);
    (server as any).registerTool = (name: string, config: any, handler: (...a: any[]) => any) => {
        if (!map.has(name)) {
            const level = levelOf(name);
            if (!level) throw new Error(`Tool ${name} is not in lib/mcp/catalogue.ts`);
            map.set(name, { level });
        }
        const hasInput = Boolean(config?.inputSchema);
        // A plain field map becomes a strict object, so a misspelt field is an error instead of being silently
        // dropped (a template saved with no body because "content" was sent for "message_body").
        if (hasInput && !isZodSchema(config.inputSchema)) config = { ...config, inputSchema: z.strictObject(config.inputSchema) };

        const perm = permissionName(name);
        const info = toolInfo(name);

        const wrapped = async (...handlerArgs: any[]) => {
            // With an input schema the SDK calls (args, extra); without one, (extra)
            const args = hasInput ? handlerArgs[0] : undefined;
            const extra = hasInput ? handlerArgs[1] : handlerArgs[0];
            const caller = callerOf(extra?.authInfo as AuthInfo | undefined);
            const level = map.get(name)!.level;
            const start = Date.now();
            const write = (status: "success" | "error", error_message?: string) =>
                void insertMcpToolLog({
                    server: serverKey,
                    tool: name,
                    status,
                    arg_keys: argKeysOf(args),
                    arg_sizes: argSizesOf(args),
                    caller_kind: caller?.kind,
                    client_id: caller?.clientId,
                    error_message,
                    latency_ms: Date.now() - start,
                });

            const isOAuth = caller?.kind === "oauth";
            if (isOAuth && !allowed(caller, name)) {
                const message = `${info?.title ?? name} (${perm}) is not switched on for this app. The owner can tick it on the MCP page under Connected apps.`;
                write("error", message);
                return refusal(message);
            }
            if (isOAuth && level !== "read") {
                const held = await gateChange({ tool: perm, level, args, grantId: caller!.subject ?? caller!.clientId ?? "" });
                if (held) {
                    write("error", held);
                    return refusal(held);
                }
            }
            try {
                const result = await handler(...handlerArgs);
                if (result?.isError && isOAuth) await releaseClaim({ tool: perm, level, args });
                write(result?.isError ? "error" : "success", result?.isError ? result?.content?.[0]?.text ?? undefined : undefined);
                return result;
            } catch (error) {
                if (isOAuth) await releaseClaim({ tool: perm, level, args });
                write("error", error instanceof Error ? error.message : String(error));
                throw error;
            }
        };
        const registered = original(name, config, wrapped);
        filterToolsList(server);
        return registered;
    };
    return server;
};
