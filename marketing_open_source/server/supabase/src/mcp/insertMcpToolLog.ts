import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface McpToolLogEntry {
    server: string;
    tool: string;
    status: "success" | "error";
    /** Names of the arguments supplied (values are not stored in full). */
    arg_keys?: string[];
    /** Truncated JSON preview of the arguments. */
    args_preview?: string;
    error_message?: string;
    latency_ms?: number;
}

/**
 * Append an MCP tool-call to the audit table `mcp_tool_log`.
 * Fire-and-forget: never throws, and silently no-ops if the table does not yet
 * exist (run the migration: supabase/migrations/00010_mcp_tool_log.sql).
 */
export const insertMcpToolLog = async (entry: McpToolLogEntry): Promise<void> => {
    try {
        const { error } = await supabase.from("mcp_tool_log").insert({
            server: entry.server,
            tool: entry.tool,
            status: entry.status,
            arg_keys: entry.arg_keys ?? null,
            args_preview: entry.args_preview ?? null,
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
