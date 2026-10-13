import { after, type NextRequest } from "next/server"
import { ingestEvents, MAX_PLANNED_DELAY_MS, processQueue } from "@/lib/instagram/engine"
import { parseWebhook, verifyChallenge, verifyWebhookSignature } from "@/lib/instagram/provider"

/**
 * /api/instagram/webhook — the Callback URL set in the Meta app's Instagram webhooks.
 *
 * GET  answers Meta's verification handshake (hub.challenge).
 * POST receives comments / DMs / button taps, stores them, acknowledges, and then drains the
 *      queue in the background so replies land within seconds.
 */

// Long enough to sleep through the longest reply pause and drain twice. Must be a literal:
// Next reads segment config statically.
export const maxDuration = 30

export async function GET(request: NextRequest) {
  const challenge = verifyChallenge(request.nextUrl.searchParams)
  if (challenge === null) return new Response("Forbidden", { status: 403 })
  return new Response(challenge, { headers: { "Content-Type": "text/plain" } })
}

export async function POST(request: NextRequest) {
  const rawBody = await request.text()
  if (!verifyWebhookSignature(rawBody, request.headers)) {
    return new Response("Invalid signature", { status: 401 })
  }

  let body: unknown
  try {
    body = JSON.parse(rawBody)
  } catch {
    return new Response("Invalid JSON", { status: 400 })
  }

  // Store before acknowledging; if this throws, Meta retries the delivery.
  const ingested = await ingestEvents(parseWebhook(body))

  after(async () => {
    // Each job carries its own pause, so at this instant most are not yet due. Drain now (for a
    // Live comment or an old retry), then again once the earliest is due, then for any slower one.
    const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)))
    const cap = (ms: number) => Math.min(ms, MAX_PLANNED_DELAY_MS)
    try {
      await processQueue()
      if (!ingested.queued) return
      await sleep(cap(ingested.earliestDelayMs) + 1000)
      await processQueue()
      if (ingested.latestDelayMs > ingested.earliestDelayMs) {
        await sleep(cap(ingested.latestDelayMs) - cap(ingested.earliestDelayMs))
        await processQueue()
      }
    } catch (err) {
      console.error("Instagram queue processing failed", err)
    }
  })

  return new Response("EVENT_RECEIVED")
}
