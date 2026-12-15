"use server"

import { requireOwner } from "@/lib/require-user"
import { issuer, oauthStatus } from "@/server/oauth/src/config"

export type McpConnectInfo = { issuer: string; enabled: boolean; reason?: string }

/** The exact base URL MCP clients must use (OAuth tokens are bound to it) and whether OAuth sign-in is on. */
export async function getMcpConnectInfo(): Promise<McpConnectInfo> {
    await requireOwner()
    const status = oauthStatus()
    return { issuer: issuer(), enabled: status.enabled, ...(status.enabled ? {} : { reason: status.reason }) }
}
