import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { insertMcpToolLog } from "../../data";
import { log } from "../../config/src/logger";
import type { Scope, RequestCaller } from "../../config/src/scopes";

// Every MCP server gets enableAudit() before its tools are registered. It:
//  - checks the caller's scope on every call (a tool's scope comes from defineTool, or from its annotations);
//  - hides tools the caller's scopes do not allow (and hidden aliases) from tools/list;
//  - logs each call to mcp_tool_log with the caller kind, client id, argument names and sizes (never the text).

export interface ToolPolicy {
    scope: Scope;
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

/** Called by defineTool before it registers, so the audit wrapper knows the tool's scope. */
/** Tool name -> scope across every server, so /mcp can refuse a tools/call with 403 before the transport (OAuth step-up). */
export const toolScopeByName = new Map<string, Scope>();

export const setToolPolicy = (server: McpServer, name: string, policy: ToolPolicy): void => {
    toolScopeByName.set(name, policy.scope);
    policyMap(server).set(name, policy);
};

/** Tools registered without defineTool: read-only -> read, destructive -> admin, anything else -> write. */
const scopeFromAnnotations = (annotations: { readOnlyHint?: boolean; destructiveHint?: boolean } | undefined): Scope => {
    if (annotations?.readOnlyHint) return "read";
    if (annotations?.destructiveHint) return "admin";
    return "write";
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

/** Replace the server's tools/list handler with one that drops tools the caller may not see. */
const filterToolsList = (server: McpServer): void => {
    if (listFiltered.has(server)) return;
    const handlers = (server.server as unknown as { _requestHandlers?: Map<string, (req: unknown, extra: any) => Promise<any>> })._requestHandlers;
    const original = handlers instanceof Map ? handlers.get("tools/list") : undefined;
    if (!handlers || !original) {
        log.warning("MCP: could not filter tools/list by scope (SDK internals changed); every tool is listed");
        listFiltered.add(server);
        return;
    }
    const map = policyMap(server);
    handlers.set("tools/list", async (request, extra) => {
        const result = await original(request, extra);
        const scopes = (extra?.authInfo as AuthInfo | undefined)?.scopes;
        const tools = Array.isArray(result?.tools) ? result.tools : [];
        return {
            ...result,
            tools: tools.filter((t: { name: string }) => {
                const policy = map.get(t.name);
                if (policy?.hidden) return false;
                return !scopes || !policy || scopes.includes(policy.scope);
            }),
        };
    });
    listFiltered.add(server);
};

/**
 * Patch a McpServer so every tool registered *afterwards* is scope-checked and logged.
 * Must be applied BEFORE the tools are registered.
 */
const isZodSchema = (v: unknown): boolean => !!v && typeof v === "object" && ("_zod" in v || "_def" in v);

export const enableAudit = (server: McpServer, serverKey: string): McpServer => {
    const original = server.registerTool.bind(server) as (...a: any[]) => any;
    const map = policyMap(server);
    (server as any).registerTool = (name: string, config: any, handler: (...a: any[]) => any) => {
        if (!map.has(name)) map.set(name, { scope: scopeFromAnnotations(config?.annotations) });
        if (!toolScopeByName.has(name)) toolScopeByName.set(name, map.get(name)!.scope);
        const hasInput = Boolean(config?.inputSchema);
        // A plain field map becomes a strict object, so a misspelt field is an error instead of being silently
        // dropped (a template saved with no body because "content" was sent for "message_body").
        if (hasInput && !isZodSchema(config.inputSchema)) config = { ...config, inputSchema: z.strictObject(config.inputSchema) };

        const wrapped = async (...handlerArgs: any[]) => {
            // With an input schema the SDK calls (args, extra); without one, (extra)
            const args = hasInput ? handlerArgs[0] : undefined;
            const extra = hasInput ? handlerArgs[1] : handlerArgs[0];
            const authInfo = extra?.authInfo as AuthInfo | undefined;
            const caller = callerOf(authInfo);
            const policy = map.get(name)!;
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

            if (authInfo && !authInfo.scopes.includes(policy.scope)) {
                const message = `insufficient_scope: ${name} needs the "${policy.scope}" scope`;
                write("error", message);
                return { content: [{ type: "text", text: message }], isError: true };
            }
            try {
                const result = await handler(...handlerArgs);
                write(result?.isError ? "error" : "success", result?.isError ? result?.content?.[0]?.text ?? undefined : undefined);
                return result;
            } catch (error) {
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
