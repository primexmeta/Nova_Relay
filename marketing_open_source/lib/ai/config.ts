import { getDb, dbEvents, type ChangeEvent } from "../db"
import { seal, open } from "../secret-box"
import { explainError, makeProvider, providerInfo, PROVIDER_TYPES, type ConnectionData, type Model, type Provider } from "./providers"
import { AI_FEATURES, roleOf, SLOTS, type AiFeature, type Role } from "./features"

// AI connections and model choices, set on the AI page and kept in the database, the way n8n keeps credentials:
// each connection is a row in `credentials` with its secret fields sealed by the app secret; `ai_model_choices` says
// which connection and model the main and fast roles use, and any feature the owner pointed somewhere else.
// Server-only. Next and the WhatsApp worker share one process, so one cache on globalThis serves both.

export type Ai = { provider: Provider; model: string; connection: { id: string; name: string; type: string } }

export type ConnectionSummary = {
    id: string
    type: string
    name: string
    hint: string | null
    /** saved but cannot be decrypted (the app secret changed): enter its key again */
    unreadable: boolean
    /** non-secret field, shown when editing */
    baseUrl: string | null
    created_at: string
}

export type Choice = { credentialId: string | null; model: string | null }

export type AiStatus = {
    connections: ConnectionSummary[]
    /** by slot: "main", "fast", or a feature key */
    choices: Record<string, Choice>
    /** at least one role has a working connection and model */
    configured: boolean
}

type Row = { id: string; type: string; name: string; hint: string | null; data_enc: string; created_at: string }
type Loaded = { status: AiStatus; data: Map<string, ConnectionData | null> }
const g = globalThis as unknown as { __aiCache2?: Promise<Loaded> | null; __aiWatch2?: boolean }

if (!g.__aiWatch2) {
    g.__aiWatch2 = true
    dbEvents.on("change", (e: ChangeEvent) => {
        if (e.table === "credentials" || e.table === "ai_model_choices") g.__aiCache2 = null
    })
}

const unseal = (enc: string): ConnectionData | null => {
    const plain = open(enc)
    if (!plain) return null
    try {
        return JSON.parse(plain) as ConnectionData
    } catch {
        return null
    }
}

const load = async (): Promise<Loaded> => {
    const db = getDb()
    const [{ data: creds, error: e1 }, { data: picks, error: e2 }] = await Promise.all([
        db.from("credentials").select("id, type, name, hint, data_enc, created_at").order("created_at", { ascending: true }),
        db.from("ai_model_choices").select("slot, credential_id, model"),
    ])
    if (e1 || e2) throw new Error(`Reading AI settings failed: ${(e1 ?? e2)!.message}`)
    const data = new Map<string, ConnectionData | null>()
    const connections: ConnectionSummary[] = ((creds ?? []) as Row[])
        .filter((c) => (PROVIDER_TYPES as string[]).includes(c.type))
        .map((c) => {
            const d = unseal(c.data_enc)
            data.set(c.id, d)
            return { id: c.id, type: c.type, name: c.name, hint: c.hint, unreadable: !d, baseUrl: d?.baseUrl ?? null, created_at: c.created_at }
        })
    const choices: Record<string, Choice> = {}
    for (const p of (picks ?? []) as { slot: string; credential_id: string | null; model: string | null }[]) {
        choices[p.slot] = { credentialId: p.credential_id, model: p.model }
    }
    const works = (c?: Choice) => !!(c?.credentialId && c.model && data.get(c.credentialId))
    return { status: { connections, choices, configured: works(choices.main) || works(choices.fast) }, data }
}

const loaded = (): Promise<Loaded> => {
    if (!g.__aiCache2) g.__aiCache2 = load().catch((e) => {
        g.__aiCache2 = null
        throw e
    })
    return g.__aiCache2
}
const forget = () => {
    g.__aiCache2 = null
}

/**
 * The provider and model a feature should call, or null when nothing usable is set (the feature then skips its AI
 * step). A feature with its own choice uses it; otherwise its role's (main or fast). Never throws.
 */
export const getAiFor = async (feature: AiFeature | Role): Promise<Ai | null> => {
    try {
        const { status, data } = await loaded()
        const own = status.choices[feature]
        const role: Role = feature === "main" || feature === "fast" ? feature : roleOf(feature)
        const pick = own?.credentialId && own.model ? own : status.choices[role]
        if (!pick?.credentialId || !pick.model) return null
        const conn = status.connections.find((c) => c.id === pick.credentialId)
        const d = data.get(pick.credentialId)
        if (!conn || !d) return null
        return { provider: makeProvider(conn.type, d), model: pick.model, connection: { id: conn.id, name: conn.name, type: conn.type } }
    } catch {
        return null
    }
}

export const getAiStatus = async (): Promise<AiStatus> => (await loaded()).status

/** The models a connection offers. Throws one plain sentence when the provider refuses. */
export const listModelsFor = async (credentialId: string): Promise<Model[]> => {
    const { status, data } = await loaded()
    const conn = status.connections.find((c) => c.id === credentialId)
    const d = data.get(credentialId)
    if (!conn) throw new Error("That connection no longer exists")
    if (!d) throw new Error("This connection's key can no longer be read. Edit it and enter the key again.")
    try {
        return await makeProvider(conn.type, d).listModels()
    } catch (e) {
        throw new Error(explainError(e, providerInfo(conn.type)?.label ?? conn.type))
    }
}

const hintFor = (d: ConnectionData) =>
    d.apiKey ? `…${d.apiKey.slice(-4)}` : d.baseUrl ? d.baseUrl.replace(/^https?:\/\//, "").replace(/\/+$/, "") : null

/**
 * Adds or updates a connection after checking it with the provider. On edit, a secret field left empty keeps the
 * saved value. The first connection also fills any empty role with the provider's suggested model.
 */
export const saveConnection = async (input: { id?: string; type: string; name: string; fields: ConnectionData }): Promise<{ id: string; models: number }> => {
    const info = providerInfo(input.type)
    if (!info) throw new Error("Pick a provider")
    const db = getDb()
    let previous: ConnectionData | null = null
    if (input.id) {
        const { data: row } = await db.from("credentials").select("type, data_enc").eq("id", input.id).maybeSingle()
        if (!row) throw new Error("That connection no longer exists")
        if (row.type !== input.type) throw new Error("A connection's provider cannot change; add a new one instead")
        previous = unseal(row.data_enc as string)
    }
    const fields: ConnectionData = {}
    for (const f of info.fields) {
        const typed = (input.fields[f.key] ?? "").trim()
        const value = typed || (f.secret ? previous?.[f.key] ?? "" : "")
        if (f.required && !value) throw new Error(`${f.label} is required`)
        if (f.key === "baseUrl" && value && !/^https?:\/\/\S+$/.test(value)) throw new Error("The URL must start with http:// or https://")
        if (value) fields[f.key] = value
    }

    let models: Model[] = []
    try {
        models = await makeProvider(input.type, fields).listModels()
    } catch (e) {
        // A few OpenAI-compatible servers have no model list; they still work with a typed model name.
        const status = (e as { status?: number })?.status
        if (!(input.type === "openai_compatible" && status === 404)) throw new Error(explainError(e, info.label))
    }

    const values = { type: input.type, name: input.name.trim() || info.label, data_enc: seal(JSON.stringify(fields)), hint: hintFor(fields) }
    let id = input.id
    if (id) {
        const { error } = await db.from("credentials").update(values).eq("id", id)
        if (error) throw new Error(error.message)
    } else {
        const { data, error } = await db.from("credentials").insert(values).select("id").single()
        if (error || !data) throw new Error(error?.message ?? "Saving failed")
        id = data.id as string
    }

    // Empty roles get this connection's suggested model (or its only model), so AI works as soon as the first key is in.
    forget()
    const { choices } = await getAiStatus()
    for (const role of ["main", "fast"] as const) {
        if (choices[role]?.credentialId) continue
        const want = info.suggest?.[role]
        if (want && (models.length === 0 || models.some((m) => m.id === want))) await saveChoice(role, id, want)
        else if (models.length === 1) await saveChoice(role, id, models[0].id)
    }
    forget()
    return { id, models: models.length }
}

/** Points a role or feature at a connection and model. For a feature, credentialId null = use its role's choice. */
export const saveChoice = async (slot: string, credentialId: string | null, model: string | null): Promise<void> => {
    if (!SLOTS.includes(slot)) throw new Error("Unknown setting")
    const m = model?.trim() || null
    if (m && !/^[\w.:@\/+-]{1,200}$/.test(m)) throw new Error("That model name has characters a model name cannot have")
    const db = getDb()
    const isFeature = AI_FEATURES.some((f) => f.key === slot)
    if (isFeature && !credentialId) {
        const { error } = await db.from("ai_model_choices").delete().eq("slot", slot)
        if (error) throw new Error(error.message)
    } else {
        const { error } = await db.from("ai_model_choices").upsert({ slot, credential_id: credentialId, model: m }, { onConflict: "slot" })
        if (error) throw new Error(error.message)
    }
    forget()
}

/** Deletes a connection. Roles that used it stop until another is picked; features fall back to their role. */
export const deleteConnection = async (id: string): Promise<void> => {
    const db = getDb()
    const { error } = await db.from("credentials").delete().eq("id", id)
    if (error) throw new Error(error.message)
    await db.from("ai_model_choices").delete().is("credential_id", null).in("slot", AI_FEATURES.map((f) => f.key))
    forget()
}
