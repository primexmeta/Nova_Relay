import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, readSessionToken } from "./session"

/** Paths anyone may open. Everything else needs the signed-in owner. */
const PUBLIC_PREFIXES = [
    "/login",
    "/api/whatsapp/incoming", // webhook: checks its own key
    "/api/system-settings", // branding only (colours, name, logo) for the login page; secrets are stripped
    "/v1",
    "/mcp",
    "/health",
    "/files", // uploaded files: public by unguessable URL
]

export const isPublicPath = (pathname: string) =>
    PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))

/** Lets public paths through and sends everyone else without a valid owner session to /login. */
export function guard(request: NextRequest): NextResponse {
    const { pathname } = request.nextUrl
    if (isPublicPath(pathname)) return NextResponse.next()
    if (readSessionToken(request.cookies.get(SESSION_COOKIE)?.value)) {
        const res = NextResponse.next()
        // the OAuth consent screen must never be framed (a hidden frame could trick a click on Approve)
        if (pathname.startsWith("/connect/")) res.headers.set("Content-Security-Policy", "frame-ancestors 'none'")
        return res
    }
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + request.nextUrl.search)}`
    return NextResponse.redirect(url)
}
