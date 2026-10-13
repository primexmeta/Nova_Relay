import type { NextRequest } from "next/server"
import { ensureSubscriptions, refreshExpiringTokens } from "@/lib/instagram/connections"
import { processQueue } from "@/lib/instagram/engine"
import { requireEnv } from "@/lib/instagram/server"

/**
 * GET /api/instagram/refresh-tokens — nightly job. Renews tokens inside their last 30 days,
 * keeps every account subscribed to the current webhook fields, and sweeps the queue.
 * Protected by `Authorization: Bearer <CRON_SECRET>`.
 */
export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${requireEnv("CRON_SECRET")}`) {
    return new Response("Unauthorized", { status: 401 })
  }
  const tokens = await refreshExpiringTokens()
  const subscriptions = await ensureSubscriptions()
  const queue = await processQueue()
  return Response.json({ tokens, subscriptions, queue })
}
