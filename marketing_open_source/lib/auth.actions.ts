"use server"

import { createClient } from "@/utils/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { isOwnerEmail } from "@/lib/owner"
import { redirect } from "next/navigation"
import { cache } from "react"

// Memoized per request so the layout and the page share one lookup instead of each paying for the auth + profile +
// branding round trips.
const loadUser = cache(async () => {
    try {
        const supabase = await createClient()
        const {
            data: { user },
            error,
        } = await supabase.auth.getUser()
        if (error || !user || !isOwnerEmail(user.email)) return null

        const admin = supabaseAdmin()
        const [{ data: profile, error: profileError }, { data: branding }] = await Promise.all([
            admin.from("users_profile").select("full_name").eq("id", user.id).maybeSingle(),
            admin.from("system_settings").select("company_name, logo_url").maybeSingle(),
        ])
        if (profileError) console.error("Profile fetch error:", profileError)

        const metaName = (user.user_metadata?.full_name || user.user_metadata?.name || null) as string | null

        return {
            ...user,
            full_name: profile?.full_name || metaName,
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
    try {
        const supabase = await createClient()
        await supabase.auth.signOut()
    } catch (error) {
        console.error("Error during logout:", error)
    }

    redirect("/login")
}
