import { randomBytes } from "node:crypto"
import { instagramActions, refreshAccessToken, subscribeToEvents } from "@/lib/instagram/provider"
import { adminClient, decrypt, encrypt } from "@/lib/instagram/server"
import { ProviderError, type ContentItem, type InstagramActions } from "@/lib/instagram/types"

/**
 * How close to the end of a token's life we renew it. Instagram tokens live sixty days, so
 * thirty leaves a month to notice the nightly job stopped.
 */
const REFRESH_WITHIN_MS = 30 * 24 * 60 * 60 * 1000

type CredentialsJoin = { access_token_encrypted: string } | { access_token_encrypted: string }[] | null

function tokenOf(credentials: CredentialsJoin): string | null {
  const row = Array.isArray(credentials) ? credentials[0] : credentials
  return row ? decrypt(row.access_token_encrypted) : null
}

export async function markConnectionUnusable(connectionId: string, status: "expired" | "error" | "revoked" = "expired") {
  await adminClient().from("instagram_connections").update({ status }).eq("id", connectionId)
}

/** What we can do with a connection right now, or null if it isn't usable. */
export async function connectionActions(connectionId: string): Promise<InstagramActions | null> {
  const { data: connection } = await adminClient()
    .from("instagram_connections")
    .select("external_account_id, status, instagram_connection_credentials(access_token_encrypted)")
    .eq("id", connectionId)
    .maybeSingle()

  const token = connection ? tokenOf(connection.instagram_connection_credentials as CredentialsJoin) : null
  if (!connection || connection.status !== "active" || !token) return null
  return instagramActions(token, connection.external_account_id)
}

// The post picker's list, kept for a couple of minutes per connection.
const CONTENT_TTL_MS = 2 * 60 * 1000
const contentCache = new Map<string, { at: number; items: ContentItem[] }>()

export async function listConnectionContent(connectionId: string): Promise<ContentItem[]> {
  const cached = contentCache.get(connectionId)
  if (cached && Date.now() - cached.at < CONTENT_TTL_MS) return cached.items

  const actions = await connectionActions(connectionId)
  if (!actions) return []

  try {
    const items = await actions.listRecentContent(24)
    contentCache.set(connectionId, { at: Date.now(), items })
    return items
  } catch (err) {
    console.error(`Listing Instagram content failed for connection ${connectionId}`, err)
    if (err instanceof ProviderError && err.details.authError) await markConnectionUnusable(connectionId, "expired")
    return []
  }
}

// Platform user ids arrive from signed callbacks; keep them to a safe charset before filtering on them.
const SAFE_USER_ID = /^[A-Za-z0-9_-]{1,64}$/

async function connectionIdsForPlatformUser(userId: string): Promise<string[]> {
  if (!SAFE_USER_ID.test(userId)) return []
  const { data, error } = await adminClient()
    .from("instagram_connections")
    .select("id")
    .or(`external_account_id.eq.${userId},metadata->>appScopedUserId.eq.${userId}`)
  if (error) throw error
  return data.map((row) => row.id)
}

/** The person removed the app on Instagram: stop using their token, keep their automations. */
export async function revokeConnectionsForPlatformUser(userId: string): Promise<number> {
  const ids = await connectionIdsForPlatformUser(userId)
  if (!ids.length) return 0
  const db = adminClient()
  const { error: credentialsError } = await db.from("instagram_connection_credentials").delete().in("connection_id", ids)
  if (credentialsError) throw credentialsError
  const { error } = await db.from("instagram_connections").update({ status: "revoked" }).in("id", ids)
  if (error) throw error
  return ids.length
}

/** Meta's data-deletion callback: revoke and destroy the token, then answer with a code. */
export async function handlePlatformDeletionRequest(userId: string): Promise<{ confirmationCode: string }> {
  const revoked = await revokeConnectionsForPlatformUser(userId)
  const confirmationCode = randomBytes(12).toString("hex")
  const { error } = await adminClient().from("instagram_data_deletion_requests").insert({
    confirmation_code: confirmationCode,
    external_user_id: userId,
    connections_revoked: revoked,
  })
  if (error) throw error
  return { confirmationCode }
}

/**
 * Re-assert the webhook fields every active account is subscribed to, so a field added to the
 * code later reaches accounts connected before it.
 */
export async function ensureSubscriptions(): Promise<{ subscribed: number; failed: number }> {
  const { data: connections, error } = await adminClient()
    .from("instagram_connections")
    .select("id, instagram_connection_credentials(access_token_encrypted)")
    .eq("status", "active")
  if (error) throw error

  const result = { subscribed: 0, failed: 0 }
  for (const connection of connections) {
    const token = tokenOf(connection.instagram_connection_credentials as CredentialsJoin)
    if (!token) continue
    try {
      await subscribeToEvents(token)
      result.subscribed++
    } catch (err) {
      console.error(`Re-subscribing webhooks failed for connection ${connection.id}`, err)
      result.failed++
    }
  }
  return result
}

export async function refreshExpiringTokens() {
  const db = adminClient()
  const { data: connections, error } = await db
    .from("instagram_connections")
    .select("id, username, token_expires_at, instagram_connection_credentials(access_token_encrypted)")
    .eq("status", "active")
    .lt("token_expires_at", new Date(Date.now() + REFRESH_WITHIN_MS).toISOString())
  if (error) throw error

  const result = { refreshed: 0, expired: 0, failed: 0, failures: [] as { connectionId: string; username: string | null; reason: string }[] }

  for (const connection of connections) {
    const token = tokenOf(connection.instagram_connection_credentials as CredentialsJoin)
    const alreadyExpired = connection.token_expires_at && new Date(connection.token_expires_at) <= new Date()
    if (!token || alreadyExpired) {
      await markConnectionUnusable(connection.id, "expired")
      result.expired++
      continue
    }

    try {
      const { accessToken, expiresAt } = await refreshAccessToken(token)
      await db
        .from("instagram_connection_credentials")
        .update({ access_token_encrypted: encrypt(accessToken) })
        .eq("connection_id", connection.id)
      await db
        .from("instagram_connections")
        .update({ token_expires_at: expiresAt.toISOString() })
        .eq("id", connection.id)
      result.refreshed++
    } catch (err) {
      console.error(`Token refresh failed for Instagram connection ${connection.id}`, err)
      if (err instanceof ProviderError && !err.details.retryable) {
        await markConnectionUnusable(connection.id, err.details.authError ? "expired" : "error")
      }
      result.failed++
      result.failures.push({
        connectionId: connection.id,
        username: connection.username,
        reason: err instanceof Error ? err.message : String(err),
      })
    }
  }

  return result
}
