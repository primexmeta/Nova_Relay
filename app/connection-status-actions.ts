"use server"

// The live WhatsApp link, for the dashboard's "WhatsApp is disconnected" strip. Asks the session itself (over the
// app's own /v1, in this same process), not the saved row, so it changes the moment the phone drops off.

import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl } from "@/lib/whatsapp-auth"

export type LiveWhatsAppStatus = {
    /** off, initializing, qr, authenticated, ready, disconnected, error, ... */
    status: string
    ready: boolean
    phone_number: string | null
    detail: string | null
    /** the owner turned it off on purpose (Disconnect on the Connect page) */
    turned_off: boolean
    last_ready_at: string | null
}

export async function getLiveWhatsAppStatus(): Promise<LiveWhatsAppStatus | null> {
    await requireOwner()
    const token = await getAuthToken()
    if (!token) return null
    try {
        const res = await fetch(`${internalApiUrl()}/v1/whatsapp/status`, {
            cache: "no-store",
            headers: { Authorization: `Bearer ${token}` },
            signal: AbortSignal.timeout(5000),
        })
        if (!res.ok) return null
        const json = (await res.json()) as Record<string, unknown>
        const d = (json.data && typeof json.data === "object" ? json.data : json) as Record<string, unknown>
        return {
            status: String(d.status ?? "unknown"),
            ready: d.ready === true,
            phone_number: typeof d.phone_number === "string" ? d.phone_number : null,
            detail: typeof d.detail === "string" ? d.detail : null,
            turned_off: d.desired === false,
            last_ready_at: typeof d.last_ready_at === "string" ? d.last_ready_at : null,
        }
    } catch {
        // the app's API did not answer: say nothing rather than a false alarm
        return null
    }
}
