import { describe, expect, test } from "vitest"
import { base32Decode, base32Encode, hashRecoveryCode, matchTotp, newRecoveryCodes, newTotpSecret, otpauthUri, stepAt, totpForStep } from "./totp"

// RFC 6238 appendix B, SHA-1 seed "12345678901234567890" (8-digit codes there; the last 6 digits are ours)
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"))

describe("totp", () => {
    test("base32 round-trips", () => {
        const buf = Buffer.from("hello, nova relay")
        expect(base32Decode(base32Encode(buf)).equals(buf)).toBe(true)
        expect(base32Encode(Buffer.from("foobar"))).toBe("MZXW6YTBOI")
    })

    test("matches the RFC 6238 test vectors", () => {
        expect(totpForStep(RFC_SECRET, stepAt(59_000))).toBe("287082")
        expect(totpForStep(RFC_SECRET, stepAt(1111111109_000))).toBe("081804")
        expect(totpForStep(RFC_SECRET, stepAt(1234567890_000))).toBe("005924")
        expect(totpForStep(RFC_SECRET, stepAt(2000000000_000))).toBe("279037")
    })

    test("accepts one step of clock drift, refuses reuse and other codes", () => {
        const secret = newTotpSecret()
        const now = 1_800_000_000_000
        const step = stepAt(now)
        expect(matchTotp(secret, totpForStep(secret, step), now)).toBe(step)
        expect(matchTotp(secret, totpForStep(secret, step - 1), now)).toBe(step - 1)
        expect(matchTotp(secret, totpForStep(secret, step + 1), now)).toBe(step + 1)
        expect(matchTotp(secret, totpForStep(secret, step - 2), now)).toBeNull()
        expect(matchTotp(secret, totpForStep(secret, step), now, step)).toBeNull()
        expect(matchTotp(secret, "12345", now)).toBeNull()
        expect(matchTotp(secret, "abcdef", now)).toBeNull()
        const code = totpForStep(secret, step)
        expect(matchTotp(secret, `${code.slice(0, 3)} ${code.slice(3)}`, now)).toBe(step)
    })

    test("otpauth link carries the secret and issuer", () => {
        const uri = otpauthUri("ABC", "owner@example.com")
        expect(uri).toContain("otpauth://totp/Nova%20Relay%3Aowner%40example.com?")
        expect(uri).toContain("secret=ABC")
        expect(uri).toContain("issuer=Nova%20Relay")
    })

    test("recovery codes are unique and hash the same however they are typed", () => {
        const codes = newRecoveryCodes()
        expect(codes).toHaveLength(10)
        expect(new Set(codes).size).toBe(10)
        expect(codes[0]).toMatch(/^[a-z0-9]{5}-[a-z0-9]{5}$/)
        expect(hashRecoveryCode(codes[0]!)).toBe(hashRecoveryCode(` ${codes[0]!.toUpperCase().replace("-", "")} `))
    })
})
