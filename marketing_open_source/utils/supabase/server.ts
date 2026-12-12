import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/** The signed-in user's Supabase client (anon key + their session cookie). Row-level security lets only the owner in. */
export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored: the proxy refreshes sessions.
          }
        },
      },
    }
  )
}
