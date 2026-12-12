import { createClient } from "@supabase/supabase-js";

import { env } from "./env";
import { log } from "./logger";
import { requireWorkspaceId } from "./workspace";
import { scopeClient } from "./scope";

// Anon key client — for public/frontend-facing operations. RLS gives it no access to workspace data.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
        persistSession: false,
    },
});

/**
 * The raw service-role client: bypasses RLS and is NOT workspace-scoped. Import it only where code genuinely
 * works across workspaces (resolving which workspace an inbound message or API key belongs to, the scheduler's
 * list of workspaces). tests/unscoped-imports.test.ts keeps the list of files allowed to import it.
 */
export const supabaseUnscoped = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
    },
});

/**
 * The client every backend module uses. Same API as the raw client, but each table query is pinned to the
 * workspace in scope (see workspace.ts): selects, updates and deletes are filtered by it, inserts and upserts
 * stamp it. Outside a workspace, touching a scoped table throws.
 */
export const supabaseAdmin: typeof supabaseUnscoped = scopeClient(supabaseUnscoped, requireWorkspaceId);

export const verifySupabaseConnection = async (): Promise<boolean> => {
    try {
        const { error } = await supabase.auth.getSession();
        if (error) {
            log.error("Supabase auth session check failed");
            return false;
        }
        return true;
    } catch (error) {
        log.error("Unexpected Supabase connectivity failure");
        return false;
    }
};
