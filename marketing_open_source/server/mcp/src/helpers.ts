import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { Client } from "whatsapp-web.js";
import type { RequestCaller } from "../../config/src/scopes";
import { levelOf } from "../../../lib/mcp/catalogue";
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
    /** must be in lib/mcp/catalogue.ts (or one of its TOOL_ALIASES); its level comes from there */
    name: string;
    title: string;
    description: string;
    /** something goes out on WhatsApp or other people can see it */
    sends?: boolean;
    /** callable but left out of tools/list (old names kept as aliases, F28) */
    hidden?: boolean;
    inputSchema: Shape;
    handler: (args: z.infer<z.ZodObject<Shape>>, ctx: ToolCallContext) => unknown | Promise<unknown>;
}

const labelled = (description: string, sends: boolean | undefined, isDelete: boolean): string => {
    const tags = [sends ? "[SENDS]" : "", isDelete ? "[DELETES]" : ""].filter(Boolean);
    return tags.length ? `${description} ${tags.join(" ")}` : description;
};

/**
 * Register one MCP tool with its level (from the catalogue) and error handling built in.
 * The server must have had enableAudit() applied first (buildMcpServer does).
 *
 *   defineTool(server, {
 *       name: "crm_delete_audience", title: "Delete an audience",
 *       description: "Delete an audience and its contacts.",
 *       inputSchema: { audience_id: z.string().uuid() },
 *       handler: ({ audience_id }) => deleteAudience(audience_id),   // returns { data } or { error, message }
 *   });
 */
export const defineTool = <Shape extends z.ZodRawShape>(server: McpServer, spec: ToolSpec<Shape>): void => {
    const level = levelOf(spec.name);
    if (!level) throw new Error(`Tool ${spec.name} is not in lib/mcp/catalogue.ts`);

    setToolPolicy(server, spec.name, { level, hidden: spec.hidden });

    const handler = async (args: Record<string, unknown>, extra: { authInfo?: AuthInfo }): Promise<ToolResult> => {
        try {
            const value = await spec.handler((args ?? {}) as z.infer<z.ZodObject<Shape>>, {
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
            description: labelled(spec.description, spec.sends, level === "delete"),
            inputSchema: { ...spec.inputSchema },
            annotations: {
                readOnlyHint: level === "read",
                idempotentHint: level === "read",
                destructiveHint: level === "edit" || level === "delete",
                openWorldHint: Boolean(spec.sends),
            },
        },
        handler
    );
};
