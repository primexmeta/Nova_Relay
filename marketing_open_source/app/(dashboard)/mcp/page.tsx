import McpView from "./mcp-view";

/**
 * MCP Servers page (owner only, like every dashboard page: the proxy and the dashboard layout check).
 * The interactive UI lives in ./mcp-view (client).
 */
export default function McpPage() {
  return <McpView />;
}
