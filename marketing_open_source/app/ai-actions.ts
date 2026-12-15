"use server"

import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/auth/owner"
import { getAiStatus, listModels, removeAiKey, saveAiModels, saveAnthropicKey, type AiStatus } from "@/lib/ai/config"

// The AI page. The key goes in once, is checked against Anthropic, stored encrypted, and never comes back out:
// these actions return only its last 4 characters.

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) })

export async function getAiSettings(): Promise<AiStatus> {
    await requireOwner()
    return getAiStatus()
}

/** Models the saved key can use. */
export async function getAiModels(): Promise<Result<{ models: { id: string; name: string }[] }>> {
    await requireOwner()
    try {
        return { ok: true, models: await listModels() }
    } catch (e) {
        return fail(e)
    }
}

export async function saveAiKey(apiKey: string): Promise<Result<{ hint: string }>> {
    await requireOwner()
    try {
        const { hint } = await saveAnthropicKey(apiKey)
        revalidatePath("/ai-settings")
        return { ok: true, hint }
    } catch (e) {
        return fail(e)
    }
}

export async function saveAiModelChoice(mainModel: string, fastModel: string): Promise<Result> {
    await requireOwner()
    try {
        await saveAiModels(mainModel, fastModel)
        revalidatePath("/ai-settings")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

export async function deleteAiKey(): Promise<Result> {
    await requireOwner()
    try {
        await removeAiKey()
        revalidatePath("/ai-settings")
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}
