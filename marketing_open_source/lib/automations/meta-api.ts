// Meta Cloud API connection — mirror of apps/worker/src/channels/meta/config.ts.
// Stored in automations.config for the pseudo-row 'meta_api'; the worker reads it.

export type MetaApiStored = {
    phone_number_id: string
    access_token: string
    verify_token: string
    app_secret: string
    graph_version: string
}

/** What the dashboard form works with: secrets are write-only (hinted, never echoed). */
export type MetaApiSettings = {
    phone_number_id: string
    verify_token: string
    graph_version: string
    /** new token to store; empty = keep the saved one */
    access_token: string
    access_token_hint: string
    /** new app secret; empty = keep the saved one */
    app_secret: string
    app_secret_set: boolean
    clear_app_secret?: boolean
}

export type MetaApiTestResult = {
    ok: boolean
    phone?: string | null
    verified_name?: string | null
    quality_rating?: string | null
    error?: string
}

export const DEFAULT_GRAPH_VERSION = "v22.0"

export function withMetaApiDefaults(raw: unknown): MetaApiStored {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<MetaApiStored>
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")
    return {
        phone_number_id: str(r.phone_number_id),
        access_token: str(r.access_token),
        verify_token: str(r.verify_token),
        app_secret: str(r.app_secret),
        graph_version: str(r.graph_version) || DEFAULT_GRAPH_VERSION,
    }
}

/** A random verify token for a fresh connection. */
export const randomVerifyToken = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join("")
