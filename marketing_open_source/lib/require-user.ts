import { cache } from "react"
import { createClient } from "@/utils/supabase/server"
import { isOwnerEmail } from "@/lib/owner"

// Server actions are public HTTP endpoints, and most of ours use the service-role client, so each one must verify the
// caller itself: signed in, and listed in OWNER_EMAILS. Memoized per request so a page calling several actions pays
// for one auth call.
export const requireOwner = cache(async () => {
    const supabase = await createClient()
    const {
        data: { user },
        error,
    } = await supabase.auth.getUser()
    if (error || !user) throw new Error("Unauthorized")
    if (!isOwnerEmail(user.email)) throw new Error("Forbidden")
    return user
})
