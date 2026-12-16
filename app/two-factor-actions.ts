"use server"

import { requireOwner } from "@/lib/auth/owner"
import { beginTwoFactorSetup, confirmTwoFactorSetup, disableTwoFactor, getTwoFactorStatus, renewRecoveryCodes, type TwoFactorStatus } from "@/lib/auth/two-factor"

// Two-step sign-in, from the welcome screen and Profile. Optional; see lib/auth/two-factor.ts.

export async function getTwoFactor(): Promise<TwoFactorStatus> {
    const owner = await requireOwner()
    return getTwoFactorStatus(owner.id)
}

/** A new secret and its otpauth:// link for the QR code. */
export async function startTwoFactor(): Promise<{ secret: string; uri: string } | { error: string }> {
    const owner = await requireOwner()
    return beginTwoFactorSetup(owner.id)
}

/** Turns two-step sign-in on with a code from the app; returns the recovery codes, shown once. */
export async function confirmTwoFactor(code: string): Promise<{ recoveryCodes: string[] } | { error: string }> {
    const owner = await requireOwner()
    return confirmTwoFactorSetup(owner.id, String(code ?? ""))
}

export async function turnOffTwoFactor(code: string): Promise<{ error?: string }> {
    const owner = await requireOwner()
    return disableTwoFactor(owner.id, String(code ?? ""))
}

export async function replaceRecoveryCodes(code: string): Promise<{ recoveryCodes: string[] } | { error: string }> {
    const owner = await requireOwner()
    return renewRecoveryCodes(owner.id, String(code ?? ""))
}
