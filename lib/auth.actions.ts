"use server"

import { createClient } from "@/utils/supabase/server"
import { redirect } from "next/navigation"

export const getUser = async () => {
    try {
        const supabase = await createClient()
        const { data: { user }, error } = await supabase.auth.getUser()

        if (error || !user) {
            return null;
        }

        return user;
    } catch (error) {
        console.error("Error getting user:", error)
        return null;
    }
}

export const logout = async () => {
    try {
        const supabase = await createClient()
        await supabase.auth.signOut()
    } catch (error) {
        console.error("Error during logout:", error)
    }
    
    redirect("/login")
}
