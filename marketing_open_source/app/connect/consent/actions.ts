"use server"

import { requireOwner } from "@/lib/auth/owner"
import { oauthStatus } from "@/server/oauth/src/config"
import { decideConsent } from "@/server/oauth/src/requests"

// The owner's answer on the Allow page. Server actions are public endpoints, so this checks the owner again and that
// OAuth is on; decideConsent checks the request is fresh and unused and keeps only known tool names.
export async function answerConsent(requestId: string, approve: boolean, tools: string[]): Promise<{ redirectTo?: string; error?: string }> {
  await requireOwner()
  const status = oauthStatus()
  if (!status.enabled) return { error: status.reason }
  if (typeof requestId !== "string" || !requestId) return { error: "Missing request." }
  return decideConsent(requestId, { approve: Boolean(approve), tools: Array.isArray(tools) ? tools : [] })
}
