"use server"

import { requireOwner } from "@/lib/auth/owner"
import { oauthStatus } from "@/server/oauth/src/config"
import { decideConsent } from "@/server/oauth/src/requests"
import { isScope, type Scope } from "@/server/config/src/scopes"

// The owner's answer on the OAuth consent screen. Server actions are public endpoints, so this checks the owner again
// and that OAuth is on; decideConsent checks the request is fresh and unused.
export async function answerConsent(requestId: string, approve: boolean, scopes: string[]): Promise<{ redirectTo?: string; error?: string }> {
  await requireOwner()
  const status = oauthStatus()
  if (!status.enabled) return { error: status.reason }
  if (typeof requestId !== "string" || !requestId) return { error: "Missing request." }
  const picked = (Array.isArray(scopes) ? scopes : []).filter(isScope) as Scope[]
  return decideConsent(requestId, { approve: Boolean(approve), scopes: picked })
}
