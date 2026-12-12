import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";
import { getFeatureFlags } from "./app/actions/featureFlags";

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
  // single auth call inside updateSession.
  const { response } = await updateSession(request);

  // Who may open which page is decided on the server, per workspace (lib/permissions.ts): each section's
  // layout calls requireSection(), and pages that need more (e.g. WhatsApp connect) check the role themselves.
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
