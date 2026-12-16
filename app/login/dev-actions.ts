"use server"

import { devLoginEnabled, devSignInOwner } from "@/lib/auth/owner"

// Local development only (DEV_LOGIN=1, never in a production build): sign in as the owner without typing the password,
// so pages can be reviewed quickly.

export async function isDevLoginEnabled(): Promise<boolean> {
  return devLoginEnabled()
}

export async function devSignIn(): Promise<{ error?: string }> {
  return devSignInOwner()
}
