"use server"

import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"
import { cache } from "react"

// Memoized per request so the layout and the page share one lookup instead of
// each paying for the auth + profile + company round trips.
const loadUser = cache(async () => {
    try {
        const supabase = await createClient()

        // get auth user
        const { data: { user }, error } = await supabase.auth.getUser()

        if (error || !user) {
            return null
        }

        // get profile data
        const { data: profile, error: profileError } = await supabase
            .from("users_profile")
            .select("full_name, company_id, role") 
            .eq("id", user.id)
            .single()

        if (profileError) {
            console.error("Profile fetch error:", profileError)
        }

        const { data } = profile?.company_id
            ? await supabase
                .from("company_settings")
                .select("name, logo_url")
                .eq("id", profile.company_id)
                .single()
            : { data: null }

        return {
            ...user,
            full_name: profile?.full_name || null,
            company_id: profile?.company_id || null,
            role: profile?.role || null, 
            company_name: data?.name || null, 
            company_logo: data?.logo_url || null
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