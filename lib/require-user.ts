import { cache } from "react"
import { createClient } from "@/utils/supabase/server"

// Server actions are public HTTP endpoints, and most of ours use the
// service-role client, so each one must verify the caller itself.
// Memoized per request so a page calling several actions pays for one auth call.
export const requireUser = cache(async () => {
    const supabase = await createClient()
    const { data: { user }, error } = await supabase.auth.getUser()

    if (error || !user) {
        throw new Error("Unauthorized")
    }

    return user
})
