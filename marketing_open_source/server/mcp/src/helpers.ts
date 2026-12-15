import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { Client } from "whatsapp-web.js";
import type { Scope, RequestCaller } from "../../config/src/scopes";
import { setToolPolicy } from "./audit";
import { callerFromAuthInfo } from "./auth";

/**
 * Shared context handed to every tool registration module. `resolveClient`
 * returns the live, ready WhatsApp client or throws a friendly error that the
 * tool wrapper turns into an MCP error result.
 */
export interface McpContext {
    resolveClient: () => Client;
}

export type ToolResult = {
    content: { type: "text"; text: string }[];
    isError?: boolean;
};

/** Wrap successful data as an MCP text result (pretty-printed JSON). */
export const ok = (data: unknown): ToolResult => ({
    content: [
        {
            type: "text",
            text: typeof data === "string" ? data : JSON.stringify(data, null, 2) ?? "null",
        },
    ],
});

/** Wrap an error message as an MCP error result. */
export const fail = (message: string): ToolResult => ({
    content: [{ type: "text", text: message }],
    isError: true,
});

const isToolResult = (value: unknown): value is ToolResult =>
    Boolean(value && typeof value === "object" && Array.isArray((value as ToolResult).content));

/**
 * Turn whatever a tool body returned into an MCP result:
 *  - a ready ToolResult passes through;
 *  - `{ error }` (a code string, or an object with .message) becomes isError, using `message` when present;
 *  - `{ data, error: null }` becomes ok(data);
 *  - anything else becomes ok(value).
 */
export const toToolResult = (value: unknown): ToolResult => {
    if (isToolResult(value)) return value;
    if (value && typeof value === "object" && "error" in value) {
        const { error, message } = value as { error?: unknown; message?: unknown };
        if (error) {
            if (typeof message === "string" && message) return fail(message);
            if (typeof error === "string") return fail(error);
            if (typeof (error as { message?: unknown }).message === "string") return fail((error as { message: string }).message);
            return fail("The tool failed");
        }
    }
    if (value && typeof value === "object" && "data" in value && Object.keys(value).every((k) => k === "data" || k === "error")) {
        return ok((value as { data: unknown }).data);
    }
    return ok(value);
};

/**
 * Run a tool body, converting thrown errors (including "client not ready")
 * and `{ error }` results into an MCP error result instead of a false success.
 */
export const run = async (fn: () => Promise<unknown>): Promise<ToolResult> => {
    try {
        return toToolResult(await fn());
    } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
    }
};

/** What a defineTool handler gets besides its arguments. */
export interface ToolCallContext {
    /** undefined only when the transport carried no auth (tests) */
    caller?: RequestCaller;
    authInfo?: AuthInfo;
}

export interface ToolSpec<Shape extends z.ZodRawShape> {
    name: string;
    title?: string;
    description: string;
    /** read = looks only, write = changes or sends, admin = delete/block/leave/disconnect/settings */
    scope: Scope;
    /** cannot be undone: the caller must pass confirm: true (D10) */
    destructive?: boolean;
    /** something goes out on WhatsApp or other people can see it */
    sends?: boolean;
    /** callable but left out of tools/list (old names kept as aliases, F28) */
    hidden?: boolean;
    inputSchema: Shape;
    handler: (args: z.infer<z.ZodObject<Shape>>, ctx: ToolCallContext) => unknown | Promise<unknown>;
}

const labelled = (spec: { description: string; destructive?: boolean; sends?: boolean }): string => {
    const tags = [spec.sends ? "SENDS" : "", spec.destructive ? "DELETES, needs confirm: true" : ""].filter(Boolean);
    return tags.length ? `${spec.description} [${tags.join("; ")}]` : spec.description;
};

/**
 * Register one MCP tool with scope, confirmation and error handling built in.
 * The server must have had enableAudit() applied first (all builders in server.ts do).
 *
 *   defineTool(server, {
 *       name: "crm_delete_audience", description: "Delete an audience and its contacts.",
 *       scope: "admin", destructive: true,
 *       inputSchema: { audience_id: z.string().uuid() },
 *       handler: ({ audience_id }) => deleteAudience(audience_id),   // returns { data } or { error, message }
 *   });
 */
export const defineTool = <Shape extends z.ZodRawShape>(server: McpServer, spec: ToolSpec<Shape>): void => {
    const shape: z.ZodRawShape = spec.destructive
        ? { ...spec.inputSchema, confirm: z.boolean().optional().describe("Must be true. This cannot be undone.") }
        : { ...spec.inputSchema };

    setToolPolicy(server, spec.name, { scope: spec.scope, hidden: spec.hidden });

    const handler = async (args: Record<string, unknown>, extra: { authInfo?: AuthInfo }): Promise<ToolResult> => {
        const { confirm, ...rest } = args ?? {};
        if (spec.destructive && confirm !== true) {
            return fail(`${spec.name} cannot be undone. Call it again with confirm: true to go ahead.`);
        }
        try {
            const value = await spec.handler(rest as z.infer<z.ZodObject<Shape>>, {
                caller: callerFromAuthInfo(extra?.authInfo),
                authInfo: extra?.authInfo,
            });
            return toToolResult(value);
        } catch (error) {
            return fail(error instanceof Error ? error.message : String(error));
        }
    };

    (server.registerTool as (...a: unknown[]) => unknown)(
        spec.name,
        {
            title: spec.title,
            description: labelled(spec),
            inputSchema: shape,
            annotations: {
                readOnlyHint: spec.scope === "read",
                destructiveHint: Boolean(spec.destructive),
                openWorldHint: Boolean(spec.sends),
            },
        },
        handler
    );
};
