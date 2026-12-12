import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

/**
 * The signed-in user's own Supabase client (anon key + their session cookie). It is NOT scoped to a workspace:
 * use it for auth calls. Everything that reads or writes data goes through createClient() in ./server, which pins it.
 */
export async function createSessionClient() {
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
            // This can be ignored if you have middleware refreshing
            // user sessions.
          }
        },
      },
    }
  )
}
