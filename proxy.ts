import { type NextRequest, NextResponse } from 'next/server'
import { updateSession } from '@/utils/supabase/middleware'
import { getFeatureFlags } from './app/actions/featureFlags'



export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl
  const flags = getFeatureFlags()

   const featureRoutes = {
    email: ['/', '/contacts', '/audience', '/campaigns', '/inbox', '/settings', '/templates', '/profile', '/staff', '/system-settings', '/leads-extractor'],
    whatsapp: ['/whatsapp'],
    instagram: ['/instagram'],
    sms: ['/sms'],
  }

  let matchedFeature: keyof typeof flags | null = null

  for (const feature in featureRoutes) {
    const routes = featureRoutes[feature as keyof typeof flags]
    console.log("routes", routes)
    const match = routes.some(
      (route) => pathname === route || pathname.startsWith(route + '/')
    )

    console.log(`Checking feature: ${feature}, match: ${match}`)
    if (match) {
      matchedFeature = feature as keyof typeof flags
      break
    }
  }

   if (matchedFeature && !flags[matchedFeature]) {
    // find first enabled feature
    const enabledFeature = Object.keys(flags).find(
      (f) => flags[f as keyof typeof flags]
    ) as keyof typeof flags | undefined

    if (enabledFeature) {
      const redirectRoute = featureRoutes[enabledFeature][0]
      return NextResponse.redirect(new URL(redirectRoute, request.url))
    }

    // none enabled → login
    return NextResponse.redirect(new URL('/login', request.url))
  }


  return await updateSession(request)
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - api (API routes)
     * - login (login page)
     * - unsubscribe (our public page)
     * - images/links with file extensions
     */
    '/((?!_next/static|_next/image|favicon.ico|api|unsubscribe|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
