"use server"

import { requireOwner } from "@/lib/auth/owner"
import { getDb } from "@/lib/db"
import { getSetupState, type SetupState } from "@/lib/onboarding"

/** Where the owner is in the first-run setup (polled by the welcome flow). */
export async function getWelcomeState(): Promise<SetupState> {
    const owner = await requireOwner()
    return getSetupState(owner.id)
}

/** Marks the welcome flow done (finished or skipped), so the dashboard stops sending the owner to it. */
export async function finishWelcome(): Promise<{ ok: boolean }> {
    const owner = await requireOwner()
    const { error } = await getDb().from("app_owner").update({ onboarded_at: new Date().toISOString() }).eq("id", owner.id)
    return { ok: !error }
}
