"use server"

import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/auth/owner"
import { deleteConnection, getAiStatus, listModelsFor, saveChoice, saveConnection, type AiStatus } from "@/lib/ai/config"
import type { Model } from "@/lib/ai/providers"

// The AI page. Keys go in once, are checked with the provider, stored encrypted, and never come back out: these
// actions return only a hint (last 4 characters or the server address).

type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string }
const fail = (e: unknown): { ok: false; error: string } => ({ ok: false, error: e instanceof Error ? e.message : String(e) })
const done = () => revalidatePath("/ai-settings")

export async function getAiSettings(): Promise<AiStatus> {
    await requireOwner()
    return getAiStatus()
}

export async function getConnectionModels(credentialId: string): Promise<Result<{ models: Model[] }>> {
    await requireOwner()
    try {
        return { ok: true, models: await listModelsFor(credentialId) }
    } catch (e) {
        return fail(e)
    }
}

export async function saveAiConnection(input: { id?: string; type: string; name: string; fields: { apiKey?: string; baseUrl?: string } }): Promise<Result<{ id: string; models: number }>> {
    await requireOwner()
    try {
        const r = await saveConnection(input)
        done()
        return { ok: true, ...r }
    } catch (e) {
        return fail(e)
    }
}

export async function deleteAiConnection(id: string): Promise<Result> {
    await requireOwner()
    try {
        await deleteConnection(id)
        done()
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}

export async function saveAiChoice(slot: string, credentialId: string | null, model: string | null): Promise<Result> {
    await requireOwner()
    try {
        await saveChoice(slot, credentialId, model)
        done()
        return { ok: true }
    } catch (e) {
        return fail(e)
    }
}
