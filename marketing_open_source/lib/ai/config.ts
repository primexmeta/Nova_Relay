import Anthropic from "@anthropic-ai/sdk"
import { getDb, dbEvents, type ChangeEvent } from "../db"
import { seal, open } from "../secret-box"

// The AI features' provider and models, set in the dashboard (AI page) and stored in the database: the key as an
// encrypted credential (credentials table), the model choice in ai_settings. Server-only. Next and the WhatsApp
// worker share one process, so one cache on globalThis serves both; any change to either table clears it.

export const DEFAULT_MAIN_MODEL = "claude-opus-5-5"
export const DEFAULT_FAST_MODEL = "claude-haiku-5-5"

export type Ai = {
    client: Anthropic
    /** replies and moderation */
    mainModel: string
    /** summaries, extraction, tags, translation, the AI builder */
    fastModel: string
}

export type AiStatus = {
    configured: boolean
    credential: { id: string; name: string; hint: string | null } | null
    /** a credential is saved but cannot be decrypted (the app secret changed): it must be entered again */
    unreadable: boolean
    mainModel: string
    fastModel: string
}

type Loaded = { ai: Ai | null; status: AiStatus }
const g = globalThis as unknown as { __aiCache?: Promise<Loaded> | null; __aiWatch?: boolean }

if (!g.__aiWatch) {
    g.__aiWatch = true
    dbEvents.on("change", (e: ChangeEvent) => {
        if (e.table === "credentials" || e.table === "ai_settings") g.__aiCache = null
    })
}

const settingsRow = async () => {
    const { data, error } = await getDb().from("ai_settings").select("*").limit(1).maybeSingle()
    if (error) throw new Error(`Reading AI settings failed: ${error.message}`)
    return data as { id: string; credential_id: string | null; main_model: string; fast_model: string } | null
}

const load = async (): Promise<Loaded> => {
    const row = await settingsRow()
    const mainModel = row?.main_model || DEFAULT_MAIN_MODEL
    const fastModel = row?.fast_model || DEFAULT_FAST_MODEL
    const empty: Loaded = { ai: null, status: { configured: false, credential: null, unreadable: false, mainModel, fastModel } }
    if (!row?.credential_id) return empty
    const { data: cred } = await getDb().from("credentials").select("id, name, hint, data_enc").eq("id", row.credential_id).maybeSingle()
    if (!cred) return empty
    const credential = { id: cred.id as string, name: cred.name as string, hint: (cred.hint as string | null) ?? null }
    const plain = open(cred.data_enc as string)
    const apiKey = plain ? (JSON.parse(plain) as { apiKey?: string }).apiKey : null
    if (!apiKey) return { ai: null, status: { ...empty.status, credential, unreadable: true } }
    return {
        ai: { client: new Anthropic({ apiKey }), mainModel, fastModel },
        status: { configured: true, credential, unreadable: false, mainModel, fastModel },
    }
}

const loaded = (): Promise<Loaded> => {
    if (!g.__aiCache) g.__aiCache = load().catch((e) => {
        g.__aiCache = null
        throw e
    })
    return g.__aiCache
}

/** The client and models, or null when no working key is saved (callers then skip their AI step). */
export const getAi = async (): Promise<Ai | null> => {
    try {
        return (await loaded()).ai
    } catch {
        return null
    }
}

export const getAiStatus = async (): Promise<AiStatus> => (await loaded()).status

const hintFor = (key: string) => `…${key.slice(-4)}`

/** The models a key can use, newest first. Throws the provider's message when the key does not work. */
export const listModels = async (apiKey?: string): Promise<{ id: string; name: string }[]> => {
    const client = apiKey ? new Anthropic({ apiKey }) : (await getAi())?.client
    if (!client) throw new Error("No API key saved yet")
    const models: { id: string; name: string }[] = []
    try {
        for await (const m of client.models.list()) models.push({ id: m.id, name: m.display_name })
    } catch (e) {
        if (e instanceof Anthropic.AuthenticationError) throw new Error("Anthropic rejected this key. Check it was copied in full and is not revoked.")
        if (e instanceof Anthropic.PermissionDeniedError) throw new Error("This key is not allowed to use the API.")
        if (e instanceof Anthropic.APIConnectionError) throw new Error("Could not reach Anthropic. Check the internet connection.")
        if (e instanceof Anthropic.APIError) throw new Error(`Anthropic answered ${e.status}: ${e.message}`)
        throw e
    }
    return models
}

/** Checks the key against the provider, saves it encrypted and makes it the one the AI features use. */
export const saveAnthropicKey = async (apiKey: string, name = "Anthropic account"): Promise<{ hint: string }> => {
    const key = apiKey.trim()
    if (!key) throw new Error("Paste an API key")
    await listModels(key) // fails with the provider's own message for a wrong or revoked key
    const db = getDb()
    const row = await settingsRow()
    const values = { type: "anthropic", name: name.trim() || "Anthropic account", data_enc: seal(JSON.stringify({ apiKey: key })), hint: hintFor(key) }
    let credentialId = row?.credential_id ?? null
    if (credentialId) {
        const { error } = await db.from("credentials").update(values).eq("id", credentialId)
        if (error) throw new Error(error.message)
    } else {
        const { data, error } = await db.from("credentials").insert(values).select("id").single()
        if (error || !data) throw new Error(error?.message ?? "Saving the key failed")
        credentialId = data.id as string
    }
    if (row) {
        const { error } = await db.from("ai_settings").update({ credential_id: credentialId }).eq("id", row.id)
        if (error) throw new Error(error.message)
    }
    g.__aiCache = null
    return { hint: values.hint }
}

export const saveAiModels = async (mainModel: string, fastModel: string): Promise<void> => {
    const row = await settingsRow()
    if (!row) throw new Error("AI settings are missing")
    const clean = (m: string, fallback: string) => (/^[\w.:@\/-]{1,100}$/.test(m.trim()) ? m.trim() : fallback)
    const { error } = await getDb()
        .from("ai_settings")
        .update({ main_model: clean(mainModel, DEFAULT_MAIN_MODEL), fast_model: clean(fastModel, DEFAULT_FAST_MODEL) })
        .eq("id", row.id)
    if (error) throw new Error(error.message)
    g.__aiCache = null
}

/** Deletes the saved key: the AI features stop until a new one is added. */
export const removeAiKey = async (): Promise<void> => {
    const row = await settingsRow()
    if (!row?.credential_id) return
    const { error } = await getDb().from("credentials").delete().eq("id", row.credential_id)
    if (error) throw new Error(error.message)
    await getDb().from("ai_settings").update({ credential_id: null }).eq("id", row.id)
    g.__aiCache = null
}
