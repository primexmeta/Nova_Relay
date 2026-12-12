import { scopeClient } from '@/lib/supabase/scope'
import { getSessionContext } from '@/lib/workspace'
import { createSessionClient } from './session'

/**
 * The signed-in user's Supabase client, pinned to their active workspace: reads are filtered to it and writes are
 * stamped with it, on top of the row-level security the database already applies. Before sign-in (login, password
 * reset) there is no workspace, so the plain client comes back and only its auth calls are useful.
 */
export async function createClient() {
  const session = await createSessionClient()
  const ctx = await getSessionContext()
  if (!ctx?.active) return session
  const workspaceId = ctx.active.workspaceId
  return scopeClient(session, () => workspaceId)
}
