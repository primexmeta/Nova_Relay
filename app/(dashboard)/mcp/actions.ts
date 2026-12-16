"use server"

import { requireOwner } from "@/lib/auth/owner"
import { oauthStatus, resourceUrl, issuer } from "@/server/oauth/src/config"
import { listConnections, revokeConnection, saveConnectionTools, type McpConnection } from "@/server/oauth/src/connections"
import { DEFAULT_LIMITS, getMcpLimits, getMcpUsageToday, saveMcpLimits, type McpLimits } from "@/server/mcp/src/limits"

// The MCP page: the one URL, connected apps (edit tools, revoke) and the daily limits. Owner only.

export type McpPageData = {
  issuer: string
  mcpUrl: string
  enabled: boolean
  reason?: string
  connections: McpConnection[]
  limits: McpLimits
  usage: { changes: number; deletes: number; resetsAt: string }
  error?: string
}

export async function getMcpPageData(): Promise<McpPageData> {
  await requireOwner()
  const status = oauthStatus()
  const [conns, limits, usage] = await Promise.all([
    listConnections(),
    getMcpLimits().catch(() => DEFAULT_LIMITS),
    getMcpUsageToday().catch(() => null),
  ])
  return {
    issuer: issuer(),
    mcpUrl: resourceUrl(),
    enabled: status.enabled,
    ...(status.enabled ? {} : { reason: status.reason }),
    connections: "data" in conns ? conns.data : [],
    limits,
    usage: usage ? { changes: usage.changes, deletes: usage.deletes, resetsAt: usage.resetsAt } : { changes: 0, deletes: 0, resetsAt: "" },
    ...("error" in conns ? { error: conns.error } : {}),
  }
}

export async function saveConnectionToolsAction(grantId: string, tools: string[]): Promise<{ error?: string; connection?: McpConnection }> {
  await requireOwner()
  if (typeof grantId !== "string" || !grantId) return { error: "Missing connection id." }
  const result = await saveConnectionTools(grantId, Array.isArray(tools) ? tools : [])
  return "error" in result ? { error: result.error } : { connection: result.data }
}

export async function revokeConnectionAction(grantId: string): Promise<{ error?: string }> {
  await requireOwner()
  if (typeof grantId !== "string" || !grantId) return { error: "Missing connection id." }
  const result = await revokeConnection(grantId)
  return "error" in result ? { error: result.error } : {}
}

export async function saveMcpLimitsAction(input: { changes: number; perApp: number; deletes: number }): Promise<{ error?: string; limits?: McpLimits }> {
  await requireOwner()
  const result = await saveMcpLimits(input)
  return "error" in result ? { error: result.error } : { limits: result.data }
}
