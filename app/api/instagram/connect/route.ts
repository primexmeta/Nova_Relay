import { randomBytes } from "node:crypto"
import { NextResponse, type NextRequest } from "next/server"
import { canManageConnections, getSessionUser } from "@/lib/instagram/auth"
import { authorizeUrl } from "@/lib/instagram/provider"
import { appUrl } from "@/lib/instagram/server"

/**
 * GET /api/instagram/connect
 * Starts Instagram Login: sets a one-time state cookie and redirects to Instagram's consent screen.
 */
const OAUTH_STATE_COOKIE = "ig_oauth_state"

export async function GET(request: NextRequest) {
  const user = await getSessionUser()
  if (!user) return NextResponse.redirect(new URL("/login", request.url))
  if (!canManageConnections(user)) return new Response("Forbidden", { status: 403 })

  const state = randomBytes(24).toString("base64url")
  let url: string
  try {
    url = authorizeUrl(state, appUrl("/api/instagram/callback", request.nextUrl.origin))
  } catch (err) {
    console.error("Instagram connect is not configured", err)
    return NextResponse.redirect(new URL("/instagram/connect?error=not_configured", request.url))
  }

  const response = NextResponse.redirect(url)
  response.cookies.set(OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/api/instagram",
  })
  return response
}
