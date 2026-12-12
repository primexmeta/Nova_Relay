"use server"

import { createClient } from "@/utils/supabase/server"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { isOwnerEmail, ownerEmails } from "@/lib/owner"

// Owner sign-in with email and password (Supabase Auth). Only addresses in OWNER_EMAILS can have an account.
// First run: no owner account exists yet, so the login page offers to set the owner's password once.

async function findAuthUser(email: string) {
  const { data, error } = await supabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 200 })
  if (error) throw new Error(error.message)
  return data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase()) ?? null
}

/** True while none of the OWNER_EMAILS addresses has an account yet. */
export async function ownerSetupNeeded(): Promise<boolean> {
  const emails = ownerEmails()
  if (!emails.length) return false
  const { data, error } = await supabaseAdmin().auth.admin.listUsers({ page: 1, perPage: 200 })
  if (error) return false
  return !data.users.some((u) => u.email && emails.includes(u.email.toLowerCase()))
}

const MIN_PASSWORD = 10

export async function createOwner(email: string, password: string): Promise<{ error?: string }> {
  const clean = email.trim().toLowerCase()
  if (!isOwnerEmail(clean)) return { error: "That email is not listed in OWNER_EMAILS." }
  if (password.length < MIN_PASSWORD) return { error: `Use at least ${MIN_PASSWORD} characters.` }
  if (!(await ownerSetupNeeded())) return { error: "The owner account already exists. Sign in instead." }
  if (await findAuthUser(clean)) return { error: "The owner account already exists. Sign in instead." }

  const { error } = await supabaseAdmin().auth.admin.createUser({ email: clean, password, email_confirm: true })
  if (error) return { error: error.message }
  return signInOwner(clean, password)
}

export async function signInOwner(email: string, password: string): Promise<{ error?: string }> {
  const clean = email.trim().toLowerCase()
  // Same message for "not an owner" and "wrong password", so the form does not reveal who the owner is.
  const denied = { error: "Wrong email or password." }
  if (!isOwnerEmail(clean)) return denied
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: clean, password })
  return error ? denied : {}
}
