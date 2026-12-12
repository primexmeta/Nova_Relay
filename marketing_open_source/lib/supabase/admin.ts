import { cache } from 'react'
import { AsyncLocalStorage } from 'node:async_hooks'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { deferredScope } from './deferred'

// Service-role access. It bypasses row-level security, so isolation between workspaces is enforced here, in code:
//  - workspaceAdmin() is pinned to the workspace this request acts on (set once membership has been verified);
//  - rawAdmin() is not, and is for the few places that genuinely work across workspaces. tests/ guard its imports.

export class NoWorkspaceError extends Error {
  constructor(what = 'this operation') {
    super(`No workspace in scope for ${what}. Call requireUser()/requireWorkspace() first, or use rawAdmin() on purpose.`)
    this.name = 'NoWorkspaceError'
  }
}

/**
 * The workspace this request acts on. Two carriers, because Next runs code in two kinds of request: React's cache()
 * gives every server-component / server-action request its own copy, and an AsyncLocalStorage store covers route
 * handlers, where cache() is not request-scoped. Both are set together, and both belong to one request only.
 */
const holder = cache(() => ({ workspaceId: null as string | null }))
const store = new AsyncLocalStorage<{ workspaceId: string }>()

export const setRequestWorkspace = (workspaceId: string) => {
  holder().workspaceId = workspaceId
  store.enterWith({ workspaceId })
}
export const requestWorkspaceId = (): string | null => store.getStore()?.workspaceId ?? holder().workspaceId

/** Service-role client with no workspace filter. Cross-workspace work only (memberships, invites, sign-up). */
export const rawAdmin = (): SupabaseClient =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

/**
 * Service-role client pinned to the workspace of whoever is calling. It can be created synchronously and used like any
 * client; the caller's workspace is found when a query runs (the request's own, once requireUser()/requireWorkspace()
 * has run, otherwise by looking up the signed-in member). With nobody signed in the query rejects: nothing runs.
 */
export const workspaceAdmin = (): SupabaseClient =>
  deferredScope(rawAdmin(), async (what) => {
    const known = requestWorkspaceId()
    if (known) return known
    const { getSessionContext } = await import('@/lib/workspace') // lazy: workspace.ts imports this file
    const ctx = await getSessionContext()
    if (!ctx?.active) throw new NoWorkspaceError(what)
    return ctx.active.workspaceId
  })
