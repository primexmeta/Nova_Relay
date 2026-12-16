// Time-based one-time passwords (RFC 6238, the codes of Google Authenticator, 1Password, Authy, Microsoft
// Authenticator...) and recovery codes. Pure functions on node:crypto: no database, no extra package.

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto"

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
export const TOTP_PERIOD = 30
export const TOTP_DIGITS = 6

export const base32Encode = (buf: Buffer): string => {
    let bits = 0, value = 0, out = ""
    for (const byte of buf) {
        value = (value << 8) | byte
        bits += 8
        while (bits >= 5) {
            out += ALPHABET[(value >>> (bits - 5)) & 31]
            bits -= 5
        }
    }
    if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31]
    return out
}

export const base32Decode = (text: string): Buffer => {
    const clean = text.toUpperCase().replace(/[\s=-]/g, "")
    let bits = 0, value = 0
    const out: number[] = []
    for (const ch of clean) {
        const i = ALPHABET.indexOf(ch)
        if (i < 0) throw new Error("Not base32")
        value = (value << 5) | i
        bits += 5
        if (bits >= 8) {
            out.push((value >>> (bits - 8)) & 255)
            bits -= 8
        }
    }
    return Buffer.from(out)
}

/** A new shared secret: 20 random bytes, base32 (what authenticator apps expect). */
export const newTotpSecret = (): string => base32Encode(randomBytes(20))

/** The time step a moment falls in. */
export const stepAt = (now = Date.now()): number => Math.floor(now / 1000 / TOTP_PERIOD)

/** The 6-digit code for one time step (RFC 4226 HOTP with the step as counter). */
export const totpForStep = (secret: string, step: number): string => {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(step))
    const mac = createHmac("sha1", base32Decode(secret)).update(counter).digest()
    const offset = mac[mac.length - 1]! & 15
    const n = (mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** TOTP_DIGITS
    return String(n).padStart(TOTP_DIGITS, "0")
}

const sameText = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/**
 * The time step a code matches, or null. Accepts the step before and after now (phone clocks drift), but never a
 * step at or before `lastUsedStep`, so a code seen once cannot be used again.
 */
export const matchTotp = (secret: string, code: string, now = Date.now(), lastUsedStep = -1): number | null => {
    const digits = code.replace(/\s/g, "")
    if (!/^\d{6}$/.test(digits)) return null
    const current = stepAt(now)
    for (const step of [current, current - 1, current + 1]) {
        if (step <= lastUsedStep) continue
        if (sameText(totpForStep(secret, step), digits)) return step
    }
    return null
}

/** The otpauth:// link inside the QR code an authenticator app scans. */
export const otpauthUri = (secret: string, account: string, issuer = "Nova Relay"): string =>
    `otpauth://totp/${encodeURIComponent(`${issuer}:${account}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${TOTP_DIGITS}&period=${TOTP_PERIOD}`

// Recovery codes: ten single-use codes for when the phone is lost. Only their hashes are stored. They are 50 random
// bits each, so a plain SHA-256 is enough (nobody can guess one to brute-force the hash).
const RECOVERY_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"
export const RECOVERY_COUNT = 10

export const normalizeRecoveryCode = (code: string): string => code.toLowerCase().replace(/[^a-z0-9]/g, "")

export const newRecoveryCodes = (count = RECOVERY_COUNT): string[] =>
    Array.from({ length: count }, () => {
        const bytes = randomBytes(10)
        const chars = Array.from(bytes, (b) => RECOVERY_ALPHABET[b % RECOVERY_ALPHABET.length]).join("")
        return `${chars.slice(0, 5)}-${chars.slice(5)}`
    })

export const hashRecoveryCode = (code: string): string => createHash("sha256").update(`nova-relay-recovery:${normalizeRecoveryCode(code)}`).digest("base64url")
