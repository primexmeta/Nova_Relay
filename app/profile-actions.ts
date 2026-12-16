"use server"

import { revalidatePath } from "next/cache"
import { getDb } from "@/lib/db"
import { changeOwnerPassword, requireOwner } from "@/lib/auth/owner"

/** The owner's display name (shown in the sidebar and top bar). */
export async function updateOwnerName(name: string): Promise<{ error?: string }> {
    const owner = await requireOwner()
    const clean = name.trim().slice(0, 80)
    const { error } = await getDb().from("app_owner").update({ full_name: clean }).eq("id", owner.id)
    if (error) return { error: error.message }
    revalidatePath("/", "layout")
    return {}
}

export async function updateOwnerPassword(current: string, next: string): Promise<{ error?: string }> {
    return changeOwnerPassword(current, next)
}
