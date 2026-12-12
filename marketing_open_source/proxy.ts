import { type NextRequest } from "next/server";
import { updateSession } from "@/utils/supabase/middleware";

export async function proxy(request: NextRequest) {
  // Runs on every navigation and every link prefetch, so keep it to the single auth call inside updateSession.
  // It lets the public paths through (login, auth callback, webhook, /v1, /mcp, /health) and sends everyone else who
  // is not the signed-in owner to /login.
  const { response } = await updateSession(request);
  return response;
}

export const config = {
  matcher: [
    /*
     * Every path except static assets: _next/static, _next/image, favicon.ico and image files.
     * /v1, /mcp and /health are served by the custom server before Next sees them; they are also let through in
     * updateSession in case a request reaches Next.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
