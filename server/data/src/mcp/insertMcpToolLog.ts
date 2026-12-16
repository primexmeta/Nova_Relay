import { db } from "../../../config";
import { log } from "../../../config";

export interface McpToolLogEntry {
    server: string;
    tool: string;
    status: "success" | "error";
    /** Names of the arguments supplied (values are not stored in full). */
    arg_keys?: string[];
    /** Size of each argument (characters of its JSON), never the value itself. */
    arg_sizes?: Record<string, number>;
    /** Legacy: no longer written (D14), kept for old rows. */
    args_preview?: string;
    /** owner | api_key | public_key | oauth */
    caller_kind?: string;
    /** OAuth client id, when the caller is an OAuth client */
    client_id?: string;
    error_message?: string;
    latency_ms?: number;
}

/**
 * Append an MCP tool-call to the audit table `mcp_tool_log`.
 * Fire-and-forget: never throws, and silently no-ops if the table does not yet
 * exist (it is created by lib/db/schema.ts).
 */
export const insertMcpToolLog = async (entry: McpToolLogEntry): Promise<void> => {
    try {
        const { error } = await db.from("mcp_tool_log").insert({
            server: entry.server,
            tool: entry.tool,
            status: entry.status,
            arg_keys: entry.arg_keys ?? null,
            arg_sizes: entry.arg_sizes ?? null,
            caller_kind: entry.caller_kind ?? null,
            client_id: entry.client_id ?? null,
            error_message: entry.error_message ?? null,
            latency_ms: entry.latency_ms ?? null,
        });
        if (error) {
            // Likely the table is missing — log once at debug level, do not disrupt the tool call.
            log.debug(`mcp_tool_log insert skipped: ${error.message}`);
        }
    } catch (error) {
        log.debug(`mcp_tool_log insert error: ${error instanceof Error ? error.message : String(error)}`);
    }
};
