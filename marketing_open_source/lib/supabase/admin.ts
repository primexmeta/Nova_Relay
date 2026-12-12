import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Service-role client. It bypasses row-level security, so only call it from server code that has already checked the
 * caller (requireOwner() in server actions, the proxy for pages, its own key check for webhooks).
 */
export const supabaseAdmin = (): SupabaseClient =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
