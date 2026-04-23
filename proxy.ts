import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";
import { getFeatureFlags } from "./app/actions/featureFlags";
import { getUser } from "./lib/auth.actions";

export async function proxy(request: NextRequest) {
  const user = await getUser();

  const { pathname } = request.nextUrl;
  const flags = getFeatureFlags();

  const roleProtectedRoutes = {
    "/whatsapp/connect": ["super_admin"],
    "/system-settings": ["super_admin", "admin"],
    "/whatsapp-api/documentation": ["super_admin", "admin"],
    "/whatsapp-api/settings": ["super_admin", "admin"],
  };

  const featureRoutes = {
    email: [
      "/",
      "/contacts",
      "/audience",
      "/campaigns",
      "/inbox",
      "/settings",
      "/templates",
      "/profile",
      "/staff",
      "/system-settings",
      "/leads-extractor",
    ],
    whatsapp: ["/whatsapp"],
    instagram: ["/instagram"],
    sms: ["/sms"],
  };

  if (user) {
    for (const route in roleProtectedRoutes) {
      const allowedRoles =
        roleProtectedRoutes[route as keyof typeof roleProtectedRoutes];

      const isMatch = pathname === route || pathname.startsWith(route + "/");

      if (isMatch && !allowedRoles.includes(user.user_metadata.role)) {
        return NextResponse.rewrite(new URL("/not-found", request.url));
      }
    }
  }

  let matchedFeature: keyof typeof flags | null = null;

  for (const feature in featureRoutes) {
    const routes = featureRoutes[feature as keyof typeof flags];
    const match = routes.some(
      (route) => pathname === route || pathname.startsWith(route + "/"),
    );

    if (match) {
      matchedFeature = feature as keyof typeof flags;
      break;
    }
  }

  //  if (matchedFeature && !flags[matchedFeature]) {
  //   // find first enabled feature
  //   const enabledFeature = Object.keys(flags).find(
  //     (f) => flags[f as keyof typeof flags]
  //   ) as keyof typeof flags | undefined

  //   if (enabledFeature) {
  //     const redirectRoute = featureRoutes[enabledFeature][0]
  //     return NextResponse.redirect(new URL(redirectRoute, request.url))
  //   }

  //   // none enabled → login
  //   return NextResponse.redirect(new URL('/login', request.url))
  // }

  if (matchedFeature && !flags[matchedFeature]) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  return await updateSession(request);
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
    "/((?!_next/static|_next/image|favicon.ico|api|unsubscribe|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
