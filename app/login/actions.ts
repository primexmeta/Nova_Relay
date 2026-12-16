"use server"

import { headers } from "next/headers"
import { completeTwoFactorSignIn, createOwnerAccount, ownerSetupNeeded as setupNeeded, signInOwner as signIn } from "@/lib/auth/owner"
import { clearOwnerLoginFailures, ownerLoginBlockedFor, recordOwnerLoginFailure } from "@/server/config/src/rateLimit"

// Owner sign-in with email and password. The first person to open a new install creates the owner account; after
// that the form only signs in.

/** The visitor's IP: the proxy's X-Forwarded-For when TRUST_PROXY is set, else the socket address server.ts stamps. */
const clientIp = async (): Promise<string> => {
  const h = await headers()
  if (process.env.TRUST_PROXY) {
    // Proxies append to X-Forwarded-For, so only the last TRUST_PROXY entries were written by proxies you run; the
    // leftmost entries come from the client and can be anything. Take the entry the nearest trusted proxy saw,
    // the same one Express picks with `trust proxy` set to a hop count (server/app.ts).
    const hops = Math.max(1, Number(process.env.TRUST_PROXY) || 1)
    const chain = (h.get("x-forwarded-for") ?? "").split(",").map((v) => v.trim()).filter(Boolean)
    const forwarded = chain[Math.max(0, chain.length - hops)]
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

const tooMany = (wait: number) => ({ error: `Too many sign-in attempts. Try again in ${Math.ceil(wait / 60)} minute${wait > 60 ? "s" : ""}.` })

/** Sign in; after 10 wrong passwords (or codes) from one IP in 15 minutes, that IP waits. */
export async function signInOwner(email: string, password: string): Promise<{ error?: string; twoFactorTicket?: string }> {
  const ip = await clientIp()
  const wait = ownerLoginBlockedFor(ip)
  if (wait) return tooMany(wait)
  const result = await signIn(email, password)
  if (result.error) recordOwnerLoginFailure(ip)
  // the failure count is cleared only once the whole sign-in succeeds, so codes share the same limit
  else if (!result.twoFactorTicket) clearOwnerLoginFailures(ip)
  return result
}

/** The second step of sign-in when two-step sign-in is on: the ticket from signInOwner and a code. */
export async function verifySignInCode(ticket: string, code: string): Promise<{ error?: string }> {
  const ip = await clientIp()
  const wait = ownerLoginBlockedFor(ip)
  if (wait) return tooMany(wait)
  const result = await completeTwoFactorSignIn(String(ticket ?? ""), String(code ?? ""))
  if (result.error) recordOwnerLoginFailure(ip)
  else clearOwnerLoginFailures(ip)
  return result
}
