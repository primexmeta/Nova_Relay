import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

const requireForgotPasswordOnFirstLogin =
  process.env.REQUIRE_FORGOT_PASSWORD_ON_FIRST_LOGIN === 'true'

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

  // Do not run code between createServerClient and
  // supabase.auth.getUser(). A simple mistake could make it very hard to debug
  // issues with users being randomly logged out.

  // IMPORTANT: DO NOT REMOVE auth.getUser()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    // allow public routes
    if (
      !request.nextUrl.pathname.startsWith('/login') &&
      !request.nextUrl.pathname.startsWith('/auth') &&
      !request.nextUrl.pathname.startsWith('/error')
    ) {
      const url = request.nextUrl.clone()
      url.pathname = '/login'
      return { response: NextResponse.redirect(url), user }
    }
  } else {
    // User is logged in
    const needsPasswordChange =
      requireForgotPasswordOnFirstLogin &&
      user.user_metadata?.needs_password_change === true
    const setupCompleted = user.user_metadata?.company_setup_completed === true
    const userRole = user.user_metadata?.role

    // Only super_admin can access setup-company, and only until setup is completed.
    if (request.nextUrl.pathname.startsWith('/setup-company')) {
      if (userRole !== 'super_admin' || setupCompleted) {
        const url = request.nextUrl.clone()
        url.pathname = '/'
        return { response: NextResponse.redirect(url), user }
      }
    }

    // 1. Force password change if needed
    if (needsPasswordChange && !request.nextUrl.pathname.startsWith('/login/change-password')) {
      const url = request.nextUrl.clone()
      url.pathname = '/login/change-password'
      return { response: NextResponse.redirect(url), user }
    }

    // 2. Force company setup if needed (and password is not needed)
    if (
      userRole === 'super_admin' &&
      !needsPasswordChange &&
      !setupCompleted &&
      !request.nextUrl.pathname.startsWith('/setup-company')
    ) {
      const url = request.nextUrl.clone()
      url.pathname = '/setup-company'
      return { response: NextResponse.redirect(url), user }
    }
  }

  // IMPORTANT: You *must* return the supabaseResponse object as it is.
  // If you're creating a new response object with NextResponse.next() make sure to:
  // 1. Pass the request in it, like so:
  //    const myNewResponse = NextResponse.next({ request })
  // 2. Copy over the cookies, like so:
  //    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
  // 3. Change the myNewResponse object to fit your needs, but avoid changing
  //    the cookies!
  // 4. Finally:
  //    return myNewResponse
  // If this is not done, you may be causing the browser and server to go out
  // of sync and terminate the user's session prematurely!

  return { response: supabaseResponse, user }
}