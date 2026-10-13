import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

// Shared server-side helpers for the Instagram integration: env, the service-role client,
// and token encryption. Never import this from a client component.

export function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`Missing environment variable: ${name}`)
  return value
}

/**
 * Absolute URL on this app, for OAuth redirects and the status links Meta asks for.
 * APP_URL wins; otherwise the request's own origin, which is right everywhere except behind
 * a proxy that rewrites the host.
 */
export function appUrl(path: string, fallbackOrigin?: string): string {
  const base = process.env.APP_URL || fallbackOrigin
  if (!base) throw new Error("Missing environment variable: APP_URL")
  return new URL(path, base).toString()
}

export const adminClient = (): SupabaseClient =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)

function key(): Buffer {
  const k = Buffer.from(requireEnv("TOKEN_ENCRYPTION_KEY"), "base64")
  if (k.length !== 32) throw new Error("TOKEN_ENCRYPTION_KEY must be 32 bytes, base64-encoded")
  return k
}

// Output format: base64(iv).base64(authTag).base64(ciphertext)
export function encrypt(plaintext: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key(), iv)
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  return [iv, cipher.getAuthTag(), ciphertext].map((b) => b.toString("base64")).join(".")
}

export function decrypt(payload: string): string {
  const [iv, tag, ciphertext] = payload.split(".").map((part) => Buffer.from(part, "base64"))
  const decipher = createDecipheriv("aes-256-gcm", key(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
}
