import type { NextRequest } from "next/server"
import { revokeConnectionsForPlatformUser } from "@/lib/instagram/connections"
import { parseSignedRequest } from "@/lib/instagram/provider"

/**
 * POST /api/instagram/deauthorize — Meta's "Deauthorize callback URL".
 * Called when someone removes the app from their Instagram settings.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null)
  const signedRequest = form?.get("signed_request")
  const parsed = typeof signedRequest === "string" ? parseSignedRequest(signedRequest) : null
  if (!parsed) return new Response("Invalid signed_request", { status: 400 })

  await revokeConnectionsForPlatformUser(parsed.userId)
  return Response.json({ success: true })
}
