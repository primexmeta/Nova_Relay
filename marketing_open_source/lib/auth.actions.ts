"use server"

import { createSessionClient } from "@/utils/supabase/session"
import { rawAdmin, workspaceAdmin } from "@/lib/supabase/admin"
import { blockedPrefixes, getSessionContext } from "@/lib/workspace"
import { redirect } from "next/navigation"
import { cache } from "react"

// Memoized per request so the layout and the page share one lookup instead of
// each paying for the auth + profile + company round trips.
const loadUser = cache(async () => {
    try {
        const ctx = await getSessionContext()
        if (!ctx) return null
        const { user, active, memberships } = ctx

        const { data: profile, error: profileError } = await rawAdmin()
            .from("users_profile")
            .select("full_name")
            .eq("id", user.id)
            .maybeSingle()
        if (profileError) console.error("Profile fetch error:", profileError)

        // the workspace's branding (company_settings holds one row per workspace)
        const { data: company } = active
            ? await workspaceAdmin().from("company_settings").select("name, logo_url").maybeSingle()
            : { data: null }

        return {
            ...user,
            full_name: profile?.full_name || null,
            company_id: active?.workspaceId ?? null,
            // `role` keeps the field name the older components read; it is the member's role in the active workspace
            role: active?.role ?? null,
            workspace: active,
            workspaces: memberships,
            blockedPrefixes: active ? await blockedPrefixes(active.role) : [],
            company_name: company?.name || active?.name || null,
            company_logo: company?.logo_url || null,
        }

    } catch (error) {
        console.error("Error getting user:", error)
        return null
    }
})

export const getUser = async () => loadUser()

export const logout = async () => {
    try {
        const supabase = await createSessionClient()
        await supabase.auth.signOut()
    } catch (error) {
        console.error("Error during logout:", error)
    }

    redirect("/login")
}