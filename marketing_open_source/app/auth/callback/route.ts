import { NextResponse, type NextRequest } from "next/server"
import { createClient } from "@/utils/supabase/server"
import { isOwnerEmail } from "@/lib/owner"

// OAuth (Google / GitHub) lands here with a one-time code. Swap it for a session, then let in only the owner.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get("code")
  const nextParam = searchParams.get("next") ?? "/"
  // only ever go somewhere on this site
  const next = nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/"

  if (!code) {
    const reason = searchParams.get("error_description") ? "oauth" : "missing_code"
    return NextResponse.redirect(`${origin}/login?error=${reason}`)
  }

  const supabase = await createClient()
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=oauth`)
  }

  if (!isOwnerEmail(data.user.email)) {
    await supabase.auth.signOut()
    return NextResponse.redirect(`${origin}/login?error=not_owner`)
  }

  return NextResponse.redirect(`${origin}${next}`)
}
