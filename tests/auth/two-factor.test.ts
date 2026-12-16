import { beforeAll, describe, expect, test, vi } from "vitest"
import { getDb } from "../../lib/db"
import { hashPassword } from "../../lib/auth/session"
import { stepAt, totpForStep } from "../../lib/auth/totp"
import {
    beginTwoFactorSetup, checkSecondFactor, confirmTwoFactorSetup, createTwoFactorTicket, disableTwoFactor, getTwoFactorStatus,
    readTwoFactorTicket, renewRecoveryCodes, resetTwoFactorForAll,
} from "../../lib/auth/two-factor"

// signInOwner touches next/headers only when it starts a session; with two-step sign-in on it returns a ticket first
vi.mock("next/headers", () => ({ cookies: async () => ({ set: () => undefined, get: () => undefined }), headers: async () => new Headers() }))

let ownerId = ""
beforeAll(async () => {
    const { data, error } = await getDb().from("app_owner").insert({ email: "owner@example.com", password_hash: await hashPassword("correct-horse-42") }).select("id").single()
    if (error) throw new Error(error.message)
    ownerId = data.id as string
})

const codeNow = (secret: string, offset = 0) => totpForStep(secret, stepAt() + offset)

describe("two-step sign-in", () => {
    test("is off until a code confirms the setup", async () => {
        expect((await getTwoFactorStatus(ownerId)).enabled).toBe(false)
        expect(await checkSecondFactor(ownerId, "000000")).toBe(true) // nothing to check while off
        const setup = await beginTwoFactorSetup(ownerId)
        if ("error" in setup) throw new Error(setup.error)
        expect(setup.uri).toContain(`secret=${setup.secret}`)
        expect((await getTwoFactorStatus(ownerId)).enabled).toBe(false)
        expect("error" in (await confirmTwoFactorSetup(ownerId, "000000"))).toBe(true)
    })

    test("on: password gives a ticket, a code works once, recovery codes work once", async () => {
        const setup = await beginTwoFactorSetup(ownerId)
        if ("error" in setup) throw new Error(setup.error)
        const done = await confirmTwoFactorSetup(ownerId, codeNow(setup.secret, -1))
        if ("error" in done) throw new Error(done.error)
        expect(done.recoveryCodes).toHaveLength(10)
        expect(await getTwoFactorStatus(ownerId)).toMatchObject({ enabled: true, recoveryLeft: 10 })

        // the secret is sealed, never stored as typed
        const { data } = await getDb().from("app_owner").select("totp_secret, totp_recovery").eq("id", ownerId).single()
        expect(String(data!.totp_secret)).not.toContain(setup.secret)
        expect(String(data!.totp_recovery)).not.toContain(done.recoveryCodes[0])

        const { signInOwner } = await import("../../lib/auth/owner")
        expect(await signInOwner("owner@example.com", "wrong-password-1")).toEqual({ error: "Wrong email or password." })
        const step1 = await signInOwner("owner@example.com", "correct-horse-42")
        expect(step1.twoFactorTicket).toBeTruthy()
        expect(readTwoFactorTicket(step1.twoFactorTicket!)?.uid).toBe(ownerId)
        expect(readTwoFactorTicket(`${step1.twoFactorTicket!}x`)).toBeNull()
        expect(readTwoFactorTicket(createTwoFactorTicket(ownerId, "owner@example.com", Date.now() - 10 * 60_000))).toBeNull()

        // the step used to confirm setup cannot be replayed; the current one works once
        expect(await checkSecondFactor(ownerId, codeNow(setup.secret, -1))).toBe(false)
        expect(await checkSecondFactor(ownerId, "123456")).toBe(codeNow(setup.secret) === "123456" || codeNow(setup.secret, 1) === "123456")
        const now = codeNow(setup.secret)
        expect(await checkSecondFactor(ownerId, now)).toBe(true)
        expect(await checkSecondFactor(ownerId, now)).toBe(false)

        const rc = done.recoveryCodes[3]!
        expect(await checkSecondFactor(ownerId, rc.toUpperCase())).toBe(true)
        expect(await checkSecondFactor(ownerId, rc)).toBe(false)
        expect((await getTwoFactorStatus(ownerId)).recoveryLeft).toBe(9)

        const renewed = await renewRecoveryCodes(ownerId, done.recoveryCodes[0]!)
        if ("error" in renewed) throw new Error(renewed.error)
        expect(await checkSecondFactor(ownerId, done.recoveryCodes[1]!)).toBe(false)
        expect((await getTwoFactorStatus(ownerId)).recoveryLeft).toBe(10)

        expect((await disableTwoFactor(ownerId, "nope")).error).toBeTruthy()
        expect(await disableTwoFactor(ownerId, renewed.recoveryCodes[0]!)).toEqual({})
        expect((await getTwoFactorStatus(ownerId)).enabled).toBe(false)
    })

    test("reset-2fa turns it off from the server", async () => {
        const setup = await beginTwoFactorSetup(ownerId)
        if ("error" in setup) throw new Error(setup.error)
        const done = await confirmTwoFactorSetup(ownerId, codeNow(setup.secret, 1))
        if ("error" in done) throw new Error(done.error)
        expect(await resetTwoFactorForAll()).toBe(1)
        expect((await getTwoFactorStatus(ownerId)).enabled).toBe(false)
        expect(await resetTwoFactorForAll()).toBe(0)
    })
})
