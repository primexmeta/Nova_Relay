"use server"

import { redirect } from "next/navigation"
import { cache } from "react"
import { getDb } from "@/lib/db"
import { getSession, signOutOwner } from "@/lib/auth/owner"

// Memoized per request so the layout and the page share one lookup.
const loadUser = cache(async () => {
    try {
        const owner = await getSession()
        if (!owner) return null
        const [{ data: profile }, { data: branding }] = await Promise.all([
            getDb().from("app_owner").select("full_name").eq("id", owner.id).maybeSingle(),
            getDb().from("system_settings").select("company_name, logo_url").limit(1).maybeSingle(),
        ])
        return {
            id: owner.id,
            email: owner.email,
            full_name: profile?.full_name || owner.email.split("@")[0],
            company_name: branding?.company_name || null,
            company_logo: branding?.logo_url || null,
        }
    } catch (error) {
        console.error("Error getting user:", error)
        return null
    }
})

export const getUser = async () => loadUser()

export const logout = async () => {
    await signOutOwner()
    redirect("/login?signed_out=1")
}
