import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";
import { getFeatureFlags } from "./app/actions/featureFlags";

const roleProtectedRoutes: Record<string, string[]> = {
  "/whatsapp/connect": ["super_admin"],
  "/system-settings": ["super_admin"],
  "/whatsapp-api/documentation": ["super_admin", "admin"],
  "/whatsapp-api/settings": ["super_admin", "admin"],
};

const featureRoutes = {
  email: ["/email"],
  whatsapp: ["/whatsapp"],
  instagram: ["/instagram"],
  sms: ["/sms"],
};

function matchesRoute(pathname: string, route: string) {
  return pathname === route || pathname.startsWith(route + "/");
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const flags = getFeatureFlags();

  // Feature flags need no network call, so check them before touching Supabase.
  const matchedFeature = (
    Object.keys(featureRoutes) as Array<keyof typeof featureRoutes>
  ).find((feature) =>
    featureRoutes[feature].some((route) => matchesRoute(pathname, route)),
  );

  if (matchedFeature && !flags[matchedFeature]) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  // This runs on every navigation and every link prefetch, so keep it to the
  // single auth call inside updateSession. The role lives in the auth user's
  // metadata, so no profile/company queries are needed here.
  const { response, user } = await updateSession(request);

  if (user) {
    const role = user.user_metadata?.role;
    const isForbidden = Object.entries(roleProtectedRoutes).some(
      ([route, allowedRoles]) =>
        matchesRoute(pathname, route) && !allowedRoles.includes(role),
    );

    if (isForbidden) {
      const notFound = NextResponse.rewrite(new URL("/not-found", request.url));
      // Carry over any refreshed session cookies.
      response.cookies.getAll().forEach((cookie) => notFound.cookies.set(cookie));
      return notFound;
    }
  }

  return response;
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
