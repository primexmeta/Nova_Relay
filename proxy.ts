import { type NextRequest } from "next/server";
import { guard } from "@/lib/auth/proxy";

export function proxy(request: NextRequest) {
  // Runs on every navigation and prefetch: only checks the signed session cookie (no database call). Public paths
  // (login, webhook, /v1, /mcp, /health, /files) pass; everyone else who is not signed in goes to /login.
  return guard(request);
}

export const config = {
  matcher: [
    /*
     * Every path except static assets: _next/static, _next/image, favicon.ico and image files.
     * /v1, /mcp, /health, /files and /api/db are served by the custom server before Next sees them.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
