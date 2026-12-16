// First-run setup: what the owner has done so far, read by the welcome flow (/welcome) and the dashboard layout.
// Server-only (no "use server"): nothing here is an endpoint.

import { getDb } from "@/lib/db"
import { getAiStatus } from "@/lib/ai/config"

export type SetupState = {
    /** the owner finished or skipped the welcome flow */
    onboarded: boolean
    /** WhatsApp has been linked at least once on this install */
    whatsappLinked: boolean
    /** WhatsApp is connected right now */
    whatsappReady: boolean
    phone: string | null
    /** at least one AI role has a working connection and model */
    aiConfigured: boolean
}

export const getSetupState = async (ownerId: string): Promise<SetupState> => {
    const db = getDb()
    const [{ data: owner }, { data: wa }, ai] = await Promise.all([
        db.from("app_owner").select("onboarded_at").eq("id", ownerId).maybeSingle(),
        db.from("whatsapp_connections").select("phone_number, status, last_ready_at").eq("id", 1).maybeSingle(),
        getAiStatus().catch(() => null),
    ])
    return {
        onboarded: Boolean(owner?.onboarded_at),
        whatsappLinked: Boolean(wa?.last_ready_at),
        whatsappReady: wa?.status === "ready",
        phone: (wa?.phone_number as string | null) ?? null,
        aiConfigured: Boolean(ai?.configured),
    }
}

/** The welcome flow is shown until the owner finishes or skips it, or WhatsApp gets linked some other way. */
export const needsOnboarding = (s: SetupState) => !s.onboarded && !s.whatsappLinked
