/**
 * Worker authentication for the dashboard.
 *
 * Every call to the worker carries a short-lived token naming the workspace, the person and their role (see
 * worker-token.ts). Nothing is cached across requests: a token is cheap to sign, and a cached one could outlive a
 * change of workspace or role.
 */

import { requireWorkspace } from "@/lib/workspace"
import { signWorkerToken } from "@/lib/worker-token"

/** A token for the signed-in member acting on their active workspace, or null when the dashboard cannot sign one. */
export async function getAuthToken(): Promise<string | null> {
  try {
    const { user, workspace } = await requireWorkspace()
    return signWorkerToken(
      { workspaceId: workspace.workspaceId, userId: user.id, role: workspace.role },
      process.env.WORKER_JWT_SECRET ?? "",
    )
  } catch (error) {
    console.error("Worker authentication error:", error instanceof Error ? error.message : error)
    return null
  }
}

/** Kept for existing callers: tokens are never cached, so a refresh is just a fresh token. */
export const refreshAuthToken = getAuthToken

/** Nothing to clear: tokens are not cached. */
export function clearAuth() {}
