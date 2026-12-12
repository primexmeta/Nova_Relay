import McpView from "./mcp-view";

/**
 * MCP Servers page. Who may open it is decided by the section guard in ./layout.tsx
 * (admins and up by default; the owner can change that under Team > Page access).
 * The interactive UI lives in ./mcp-view (client).
 */
export default function McpPage() {
  return <McpView />;
}
