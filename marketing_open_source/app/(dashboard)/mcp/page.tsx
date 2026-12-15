import McpView from "./mcp-view"
import { getMcpPageData } from "./actions"

export const dynamic = "force-dynamic"

/** The MCP page (owner only, like every dashboard page). Data is read here; ./mcp-view lays it out. */
export default async function McpPage() {
  const data = await getMcpPageData()
  return <McpView data={data} />
}
