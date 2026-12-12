import { cache } from "react"
import { requireWorkspace } from "@/lib/workspace"

// Server actions are public HTTP endpoints, and most of ours use the
// service-role client, so each one must verify the caller itself.
// Verifying the caller also fixes which workspace the request acts on: the workspace-pinned
// clients (utils/supabase/server, lib/supabase/admin) refuse to run until this has happened.
// Memoized per request so a page calling several actions pays for one auth call.
export const requireUser = cache(async () => {
    const { user } = await requireWorkspace()
    return user
})
