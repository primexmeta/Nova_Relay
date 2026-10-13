import type { NextRequest } from "next/server"
import { handlePlatformDeletionRequest } from "@/lib/instagram/connections"
import { parseSignedRequest } from "@/lib/instagram/provider"
import { adminClient, appUrl } from "@/lib/instagram/server"

/**
 * /api/instagram/data-deletion — Meta's "Data deletion request URL".
 *
 * POST: Meta forwards someone's deletion request. The account is disconnected and its token
 *       destroyed; we answer with a status URL and confirmation code, as Meta requires.
 * GET ?code=…: the status URL itself.
 */
export async function POST(request: NextRequest) {
  const form = await request.formData().catch(() => null)
  const signedRequest = form?.get("signed_request")
  const parsed = typeof signedRequest === "string" ? parseSignedRequest(signedRequest) : null
  if (!parsed) return new Response("Invalid signed_request", { status: 400 })

  const { confirmationCode } = await handlePlatformDeletionRequest(parsed.userId)
  return Response.json({
    url: appUrl(`/api/instagram/data-deletion?code=${confirmationCode}`, request.nextUrl.origin),
    confirmation_code: confirmationCode,
  })
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code") ?? ""
  if (!/^[a-f0-9]{24}$/.test(code)) return Response.json({ error: "Unknown confirmation code" }, { status: 404 })

  const { data } = await adminClient()
    .from("instagram_data_deletion_requests")
    .select("created_at")
    .eq("confirmation_code", code)
    .maybeSingle()
  if (!data) return Response.json({ error: "Unknown confirmation code" }, { status: 404 })

  return Response.json({
    confirmation_code: code,
    received_at: data.created_at,
    status: "completed",
    detail: "The Instagram account was disconnected and its access token deleted.",
  })
}
