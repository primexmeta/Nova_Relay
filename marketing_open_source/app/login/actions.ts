"use server"

import { createOwnerAccount, ownerSetupNeeded as setupNeeded, signInOwner as signIn } from "@/lib/auth/owner"

// Owner sign-in with email and password. The first person to open a new install creates the owner account; after
// that the form only signs in.

export async function ownerSetupNeeded(): Promise<boolean> {
  return setupNeeded()
}

export async function createOwner(email: string, password: string): Promise<{ error?: string }> {
  return createOwnerAccount(email, password)
}

export async function signInOwner(email: string, password: string): Promise<{ error?: string }> {
  return signIn(email, password)
}
