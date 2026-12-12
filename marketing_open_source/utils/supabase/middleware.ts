import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { isOwnerEmail } from '@/lib/owner'

/** Paths anyone may open. Everything else needs the signed-in owner. */
const PUBLIC_PREFIXES = [
  '/login',
  '/auth/',
  '/api/whatsapp/incoming', // webhook: checks its own key
  '/api/system-settings', // branding only (colours, name, logo) for the login page; secrets are stripped
  '/v1',
  '/mcp',
  '/health',
]

export const isPublicPath = (pathname: string) =>
  PUBLIC_PREFIXES.some((p) => (p.endsWith('/') ? pathname.startsWith(p) : pathname === p || pathname.startsWith(p + '/')))

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({
            request,
          })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Do not run code between createServerClient and supabase.auth.getUser(). IMPORTANT: DO NOT REMOVE auth.getUser()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl
  if (isPublicPath(pathname)) return { response: supabaseResponse, user }

  // A redirect has to carry the refreshed (or cleared) auth cookies, or the browser and server fall out of sync.
  const redirectTo = (path: string, search = '') => {
    const url = request.nextUrl.clone()
    url.pathname = path
    url.search = search
    const res = pathname.startsWith('/api/')
      ? NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
      : NextResponse.redirect(url)
    supabaseResponse.cookies.getAll().forEach((c) => res.cookies.set(c))
    return res
  }

  if (!user) {
    const next = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`
    return { response: redirectTo('/login', next), user }
  }

  // Signed in, but not one of OWNER_EMAILS: end the session and say why.
  if (!isOwnerEmail(user.email)) {
    await supabase.auth.signOut()
    return { response: redirectTo('/login', '?error=not_owner'), user: null }
  }

  // IMPORTANT: return supabaseResponse as it is, so its cookies reach the browser.
  return { response: supabaseResponse, user }
}
