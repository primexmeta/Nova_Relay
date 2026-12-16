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
     * Every path except Next's own assets and the few named icon files (app/ and public/). Only these names are
     * skipped: a page or route whose URL merely ends in ".png" still goes through the sign-in check.
     * /v1, /mcp, /health, /files and /api/db are served by the custom server before Next sees them.
     */
    "/((?!_next/static/|_next/image|favicon\\.ico|icon\\.svg|apple-icon\\.png|logo\\.svg|chat-doodles(?:-dark)?\\.svg|icon-192\\.png|icon-512\\.png).*)",
  ],
};
