import { NextResponse, type NextRequest } from "next/server"
import { canManageConnections, getSessionUser } from "@/lib/instagram/auth"
import { completeAuthorization, subscribeToEvents } from "@/lib/instagram/provider"
import { adminClient, appUrl, encrypt } from "@/lib/instagram/server"

/**
 * GET /api/instagram/callback
 * Instagram redirects here after consent. Exchanges the code for a long-lived token, stores it
 * encrypted, and subscribes the account to comment / message webhooks.
 */
const OAUTH_STATE_COOKIE = "ig_oauth_state"

export async function GET(request: NextRequest) {
  const origin = request.nextUrl.origin
  const finish = (query: string) => {
    const response = NextResponse.redirect(appUrl(`/instagram/connect?${query}`, origin))
    response.cookies.delete({ name: OAUTH_STATE_COOKIE, path: "/api/instagram" })
    return response
  }

  const params = request.nextUrl.searchParams
  if (params.get("error")) return finish("error=denied")

  const saved = request.cookies.get(OAUTH_STATE_COOKIE)?.value
  if (!saved || saved !== params.get("state")) return finish("error=state")

  const user = await getSessionUser()
  if (!user) return NextResponse.redirect(new URL("/login", request.url))
  if (!canManageConnections(user)) return finish("error=forbidden")

  const code = params.get("code")
  if (!code) return finish("error=code")

  try {
    const account = await completeAuthorization(code, appUrl("/api/instagram/callback", origin))
    const db = adminClient()

    // Reconnecting the same account revives its row (and the automations built on it).
    const { data: connection, error: writeError } = await db
      .from("instagram_connections")
      .upsert(
        {
          external_account_id: account.externalAccountId,
          username: account.username ?? null,
          display_name: account.displayName ?? null,
          avatar_url: account.avatarUrl ?? null,
          status: "active",
          scopes: account.scopes,
          token_expires_at: account.tokenExpiresAt?.toISOString() ?? null,
          metadata: account.metadata ?? {},
          created_by: user.id,
        },
        { onConflict: "external_account_id" },
      )
      .select("id")
      .single()
    if (writeError) throw writeError

    const { error: credentialsError } = await db
      .from("instagram_connection_credentials")
      .upsert({ connection_id: connection.id, access_token_encrypted: encrypt(account.accessToken) })
    if (credentialsError) throw credentialsError

    await subscribeToEvents(account.accessToken)
    return finish("connected=1")
  } catch (err) {
    console.error("Connecting Instagram failed", err)
    return finish("error=connect_failed")
  }
}
