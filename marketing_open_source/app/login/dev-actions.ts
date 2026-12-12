"use server"

import { randomBytes } from "node:crypto"
import { createClient } from "@/utils/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { ownerEmails } from "@/lib/owner"

// Local development sign-in, so pages can be reviewed before Google/GitHub OAuth is configured.
// It creates a real Supabase session for the first OWNER_EMAILS address, so every normal auth check still runs.
// It only works when ALL of these hold: not a production build, DEV_LOGIN=1, and Supabase runs on this machine.

export async function isDevLoginEnabled(): Promise<boolean> {
  if (process.env.NODE_ENV === "production") return false
  if (process.env.DEV_LOGIN !== "1") return false
  try {
    const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname
    return host === "127.0.0.1" || host === "localhost"
  } catch {
    return false
  }
}

export async function devSignIn(): Promise<{ error?: string }> {
  if (!(await isDevLoginEnabled())) return { error: "Dev sign-in is off." }
  const email = ownerEmails()[0]
  if (!email) return { error: "Set OWNER_EMAILS in .env.local first." }

  // A one-time login link verified on the spot: no password is set or changed, so other signed-in tabs stay signed in.
  const admin = supabaseAdmin()
  const { data: list, error: listError } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 })
  if (listError) return { error: listError.message }
  if (!list.users.some((u) => u.email?.toLowerCase() === email)) {
    const { error: createError } = await admin.auth.admin.createUser({ email, password: randomBytes(24).toString("hex"), email_confirm: true })
    if (createError) return { error: createError.message }
  }
  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email })
  if (linkError || !link.properties?.hashed_token) return { error: linkError?.message ?? "Could not create a login link." }

  const supabase = await createClient()
  const { error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token })
  return error ? { error: error.message } : {}
}
