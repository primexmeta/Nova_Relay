-- ---------------------------------------------------------------------------
-- Audit log for MCP (Model Context Protocol) tool calls
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS mcp_tool_log (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    server          TEXT NOT NULL,
    tool            TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('success', 'error')),
    arg_keys        TEXT[],
    args_preview    TEXT,
    error_message   TEXT,
    latency_ms      INTEGER,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mcp_tool_log_server_created
    ON mcp_tool_log (server, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_mcp_tool_log_tool_created
    ON mcp_tool_log (tool, created_at DESC);

ALTER TABLE mcp_tool_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_all_mcp_tool_log"
    ON mcp_tool_log FOR ALL TO service_role USING (true) WITH CHECK (true);
