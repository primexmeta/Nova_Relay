import type { Client } from "whatsapp-web.js";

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
            text: typeof data === "string" ? data : JSON.stringify(data, null, 2),
        },
    ],
});

/** Wrap an error message as an MCP error result. */
export const fail = (message: string): ToolResult => ({
    content: [{ type: "text", text: message }],
    isError: true,
});

/**
 * Run a tool body, converting thrown errors (including "client not ready")
 * into a structured MCP error result instead of crashing the transport.
 */
export const run = async (fn: () => Promise<unknown>): Promise<ToolResult> => {
    try {
        return ok(await fn());
    } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
    }
};
