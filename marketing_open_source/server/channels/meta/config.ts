// Meta Cloud API connection. Saved by the dashboard into automations.config for the
// pseudo-row 'meta_api' (apps/web "Meta API connection" dialog); the worker only reads it.

import { getAutomation } from "../../automations/store";
import { perWorkspace } from "../../config";

export const META_API_KEY = "meta_api";
export const DEFAULT_GRAPH_VERSION = "v22.0";

export interface MetaApiConfig {
    phone_number_id: string;
    access_token: string;
    /** what the dashboard shows Meta as the webhook verify token */
    verify_token: string;
    /** app secret — when set, webhook signatures (X-Hub-Signature-256) are verified */
    app_secret: string;
    graph_version: string;
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export const normalizeMetaConfig = (raw: unknown): MetaApiConfig => {
    const r = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Record<string, unknown>;
    const version = str(r.graph_version);
    return {
        phone_number_id: str(r.phone_number_id).replace(/\D/g, ""),
        access_token: str(r.access_token),
        verify_token: str(r.verify_token),
        app_secret: str(r.app_secret),
        graph_version: /^v\d+\.\d+$/.test(version) ? version : DEFAULT_GRAPH_VERSION,
    };
};

export const isMetaConfigValid = (c: MetaApiConfig) => !!c.phone_number_id && !!c.access_token;

const CACHE_MS = 20_000;
const cache = perWorkspace(() => ({ entry: null as { at: number; config: MetaApiConfig } | null }));

/** The current workspace's saved connection (cached briefly — sends happen in bursts). */
export const loadMetaConfig = async (force = false): Promise<MetaApiConfig> => {
    const slot = cache();
    if (!force && slot.entry && Date.now() - slot.entry.at < CACHE_MS) return slot.entry.config;
    const row = await getAutomation(META_API_KEY);
    const config = normalizeMetaConfig(row?.config);
    slot.entry = { at: Date.now(), config };
    return config;
};

export const isMetaConfigured = async () => isMetaConfigValid(await loadMetaConfig());
