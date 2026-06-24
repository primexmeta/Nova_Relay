import { redirect } from "next/navigation";
import { getUser } from "@/lib/auth.actions";
import McpView from "./mcp-view";

/**
 * MCP Servers page — restricted to super_admin. Non-super-admins are redirected
 * to the dashboard home. The interactive UI lives in ./mcp-view (client).
 */
export default async function McpPage() {
  const user = await getUser();
  if (!user || user.role !== "super_admin") {
    redirect("/");
  }
  return <McpView />;
}
