import { createClient } from "@/utils/supabase/server"

// Connecting and disconnecting an Instagram account changes what the whole app replies as,
// so it is held to the same roles that manage staff.
export const CONNECT_ROLES = ["super_admin", "admin"]

export async function getSessionUser() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  return user
}

export function canManageConnections(user: { user_metadata?: { role?: string } } | null): boolean {
  return Boolean(user && CONNECT_ROLES.includes(user.user_metadata?.role ?? ""))
}
