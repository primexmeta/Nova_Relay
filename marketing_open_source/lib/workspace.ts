import { cache } from 'react'
import { cookies } from 'next/headers'
import { createSessionClient } from '@/utils/supabase/session'
import { rawAdmin, setRequestWorkspace } from '@/lib/supabase/admin'
import { atLeast, workspaceRoleOf, type WorkspaceRole } from '@/lib/permissions'

export const ACTIVE_WORKSPACE_COOKIE = 'active_workspace'

export interface Membership {
  workspaceId: string
  name: string
  role: WorkspaceRole
}

/** Every workspace a user belongs to, oldest first. Read with the service role: it is the source of the user's access. */
export async function loadMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await rawAdmin()
    .from('workspace_members')
    .select('role, workspace:workspaces(id, name, created_at)')
    .eq('user_id', userId)
  if (error) throw new Error(`Could not load workspaces: ${error.message}`)
  return (data ?? [])
    .map((row) => {
      const ws = (Array.isArray(row.workspace) ? row.workspace[0] : row.workspace) as { id: string; name: string; created_at: string } | null
      return ws ? { workspaceId: ws.id, name: ws.name, role: workspaceRoleOf(row.role), createdAt: ws.created_at } : null
    })
    .filter((m): m is Membership & { createdAt: string } => m !== null)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map(({ createdAt: _created, ...m }) => m)
}

/**
 * Who is signed in and which of their workspaces this request acts on: the one in the cookie if they still belong to
 * it, otherwise their oldest. Memoised per request, and it pins the request's workspace so the scoped clients work.
 */
export const getSessionContext = cache(async () => {
  const session = await createSessionClient()
  const {
    data: { user },
    error,
  } = await session.auth.getUser()
  if (error || !user) return null

  const memberships = await loadMemberships(user.id)
  const wanted = (await cookies()).get(ACTIVE_WORKSPACE_COOKIE)?.value
  const active = memberships.find((m) => m.workspaceId === wanted) ?? memberships[0] ?? null
  if (active) setRequestWorkspace(active.workspaceId)
  return { user, memberships, active }
})

/** The signed-in user, with their workspace resolved. Throws when signed out or when they belong to no workspace. */
export async function requireWorkspace(min?: WorkspaceRole) {
  const ctx = await getSessionContext()
  if (!ctx) throw new Error('Unauthorized')
  if (!ctx.active) throw new Error('You do not belong to a workspace')
  if (min && !atLeast(ctx.active.role, min)) throw new Error('Forbidden')
  return { user: ctx.user, workspace: ctx.active, memberships: ctx.memberships }
}

// ---------------------------------------------------------------------------
// Page access
// ---------------------------------------------------------------------------
import { notFound } from 'next/navigation'
import { workspaceAdmin } from '@/lib/supabase/admin'
import { SECTIONS, SECTION_KEYS, canOpenSection, type PageAccess, type SectionKey } from '@/lib/permissions'

/** The owner's per-section choices for the active workspace (sections with no row use the defaults). */
export const loadPageAccess = cache(async (): Promise<PageAccess> => {
  const { data } = await workspaceAdmin().from('workspace_route_access').select('section, min_role')
  const out: PageAccess = {}
  for (const row of data ?? []) {
    if (Object.hasOwn(SECTIONS, row.section)) out[row.section as SectionKey] = workspaceRoleOf(row.min_role)
  }
  return out
})

/** Use at the top of a section's layout: a member who may not open the section gets the not-found page. */
export async function requireSection(section: SectionKey) {
  const { workspace } = await requireWorkspace()
  if (!canOpenSection(workspace.role, section, await loadPageAccess())) notFound()
}

/** Path prefixes the signed-in member may not open, for the sidebar to hide. */
export async function blockedPrefixes(role: WorkspaceRole): Promise<string[]> {
  const overrides = await loadPageAccess()
  const blocked: string[] = SECTION_KEYS.filter((k) => !canOpenSection(role, k, overrides)).flatMap((k) => [...SECTIONS[k].prefixes])
  // linking the workspace's number is for admins and up whatever the section's setting
  if (!atLeast(role, 'admin')) blocked.push('/whatsapp/connect')
  return blocked
}
