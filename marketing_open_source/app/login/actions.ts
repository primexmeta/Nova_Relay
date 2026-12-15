"use server"

import { headers } from "next/headers"
import { createOwnerAccount, ownerSetupNeeded as setupNeeded, signInOwner as signIn } from "@/lib/auth/owner"
import { clearOwnerLoginFailures, ownerLoginBlockedFor, recordOwnerLoginFailure } from "@/server/config/src/rateLimit"

// Owner sign-in with email and password. The first person to open a new install creates the owner account; after
// that the form only signs in.

/** The visitor's IP: the proxy's X-Forwarded-For when TRUST_PROXY is set, else the socket address server.ts stamps. */
const clientIp = async (): Promise<string> => {
  const h = await headers()
  if (process.env.TRUST_PROXY) {
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim()
    if (forwarded) return forwarded
  }
  return h.get("x-mkt-socket-ip") ?? "unknown"
}

export async function ownerSetupNeeded(): Promise<boolean> {
  return setupNeeded()
}

export async function createOwner(email: string, password: string): Promise<{ error?: string }> {
  return createOwnerAccount(email, password)
}

/** Sign in; after 10 wrong passwords from one IP in 15 minutes, that IP waits (F11). */
export async function signInOwner(email: string, password: string): Promise<{ error?: string }> {
  const ip = await clientIp()
  const wait = ownerLoginBlockedFor(ip)
  if (wait) return { error: `Too many sign-in attempts. Try again in ${Math.ceil(wait / 60)} minute${wait > 60 ? "s" : ""}.` }
  const result = await signIn(email, password)
  if (result.error) recordOwnerLoginFailure(ip)
  else clearOwnerLoginFailures(ip)
  return result
}
