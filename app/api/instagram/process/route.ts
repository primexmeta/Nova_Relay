import type { NextRequest } from "next/server"
import { processQueue } from "@/lib/instagram/engine"
import { requireEnv } from "@/lib/instagram/server"

/**
 * GET /api/instagram/process — safety-net sweep for queued events that weren't drained inline
 * (retries after a rate limit, a crash mid-run). Call it from a cron with
 * `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this header itself).
 */
export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (request.headers.get("authorization") !== `Bearer ${requireEnv("CRON_SECRET")}`) {
    return new Response("Unauthorized", { status: 401 })
  }
  return Response.json(await processQueue())
}
