import { createClient } from "@supabase/supabase-js";

import { env } from "./env";
import { log } from "./logger";

// Anon key client — for public/frontend-facing operations. RLS gives it no access to app data.
export const supabase = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
        persistSession: false,
    },
});

/**
 * The service-role client every backend module uses. It bypasses RLS: this server is the only writer of the
 * server-owned tables (connections, inbox, logs) and acts for the single owner.
 */
export const supabaseAdmin = createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
        persistSession: false,
        autoRefreshToken: false,
    },
});

/** Reaches the database with the service-role key, so a wrong URL, a wrong key or a missing schema all fail here. */
export const verifySupabaseConnection = async (): Promise<boolean> => {
    try {
        const { error } = await supabaseAdmin.from("system_settings").select("id").limit(1);
        if (error) {
            log.error(`Supabase check failed: ${error.message}`);
            return false;
        }
        return true;
    } catch (error) {
        log.error(`Unexpected Supabase connectivity failure: ${error instanceof Error ? error.message : String(error)}`);
        return false;
    }
};
