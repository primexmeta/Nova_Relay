/**
 * API authentication for the dashboard.
 *
 * Every call from the dashboard to the app's own /v1 API carries a short-lived token naming the signed-in owner (see
 * worker-token.ts). Nothing is cached across requests: a token is cheap to sign.
 */

import { requireOwner } from "@/lib/require-user"
import { signWorkerToken } from "@/lib/worker-token"

/** A token for the signed-in owner, or null when the dashboard cannot sign one. */
export async function getAuthToken(): Promise<string | null> {
  try {
    const user = await requireOwner()
    return signWorkerToken({ userId: user.id }, process.env.APP_SECRET ?? "")
  } catch (error) {
    console.error("API authentication error:", error instanceof Error ? error.message : error)
    return null
  }
}

/** Kept for existing callers: tokens are never cached, so a refresh is just a fresh token. */
export const refreshAuthToken = getAuthToken

/** Nothing to clear: tokens are not cached. */
export function clearAuth() {}

/** Base URL for server-side calls to the app's own /v1 API (same process, loopback). */
export const internalApiUrl = () => {
    // the address server.ts listens on (HOST); a wildcard listener is reached through loopback
    const host = process.env.HOST?.trim() || "127.0.0.1"
    const reach = host === "0.0.0.0" ? "127.0.0.1" : host === "::" ? "[::1]" : host.includes(":") ? `[${host}]` : host
    return `http://${reach}:${process.env.PORT ?? 3000}`
}
