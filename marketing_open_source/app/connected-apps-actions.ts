"use server"

import { requireOwner } from "@/lib/auth/owner"
import { issuer, oauthStatus } from "@/server/oauth/src/config"
import { listConnectedApps, revokeGrant, type ConnectedApp } from "@/server/oauth/src/grants"

// Connected apps (MCP OAuth) on the MCP page: who is connected, and revoke.

export async function getConnectedApps(): Promise<{ apps: ConnectedApp[]; issuer: string; enabled: boolean; reason?: string; error?: string }> {
  await requireOwner()
  const status = oauthStatus()
  const result = await listConnectedApps()
  return {
    apps: "data" in result ? result.data : [],
    error: "error" in result ? result.error : undefined,
    issuer: issuer(),
    enabled: status.enabled,
    reason: status.enabled ? undefined : status.reason,
  }
}

export async function revokeConnectedApp(grantId: string): Promise<{ error?: string }> {
  await requireOwner()
  if (typeof grantId !== "string" || !grantId) return { error: "Missing connection id." }
  const result = await revokeGrant(grantId)
  return "error" in result ? { error: result.error } : {}
}
