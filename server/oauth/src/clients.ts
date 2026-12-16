// OAuth clients: registered through /oauth/register (DCR, RFC 7591) or identified by the URL of a client metadata
// document (CIMD), e.g. https://claude.ai/oauth/claude-code-client-metadata. Server side only.

import { OAuthClientMetadataSchema } from "@modelcontextprotocol/sdk/shared/auth.js";
import { redirectUriMatches } from "@modelcontextprotocol/sdk/server/auth/handlers/authorize.js";
import {
    InvalidClientError,
    InvalidClientMetadataError,
    InvalidRedirectUriError,
    TemporarilyUnavailableError,
} from "./errors";
import { getDb } from "../../../lib/db";
import { safeFetch } from "../../config/src/safeFetch";
import { isLoopbackHost } from "./config";
import { newSecret, nowIso, safeEqual, sha256Hex } from "./crypto";

export { redirectUriMatches };

export type AuthMethod = "none" | "client_secret_post" | "client_secret_basic";

export interface OAuthClientRow {
    id: string;
    client_id: string;
    kind: "dcr" | "cimd";
    client_name: string | null;
    client_uri: string | null;
    logo_uri: string | null;
    redirect_uris: string[];
    token_endpoint_auth_method: AuthMethod;
    secret_hash: string | null;
    metadata: Record<string, unknown> | null;
    fetched_at: string | null;
    last_used_at: string | null;
    created_at: string;
}

const AUTH_METHODS: AuthMethod[] = ["none", "client_secret_post", "client_secret_basic"];
const MAX_DCR_CLIENTS = 500;
const CIMD_CACHE_MS = 60 * 60 * 1000;
const CIMD_MAX_BYTES = 64 * 1024;

const BLOCKED_SCHEMES = new Set(["javascript:", "data:", "file:", "vbscript:", "about:", "blob:", "ftp:", "ws:", "wss:"]);

/** A redirect URI an app may register: https, http only on loopback, or an app's own scheme (cursor://...). */
export const redirectUriProblem = (uri: string): string | null => {
    let u: URL;
    try {
        u = new URL(uri);
    } catch {
        return `${uri} is not a valid URL`;
    }
    if (u.hash) return "redirect URIs cannot have a fragment";
    if (BLOCKED_SCHEMES.has(u.protocol)) return `${u.protocol} redirect URIs are not allowed`;
    if (u.protocol === "http:" && !isLoopbackHost(u.hostname)) return "http redirect URIs are only allowed on localhost";
    return null;
};

export const isCimdClientId = (clientId: string): boolean => {
    try {
        const u = new URL(clientId);
        return u.protocol === "https:" && u.pathname !== "/" && !u.hash && !u.username && !u.password;
    } catch {
        return false;
    }
};

// ── DCR ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface RegisteredClient extends Record<string, unknown> {
    client_id: string;
    client_secret?: string;
    client_id_issued_at: number;
    client_secret_expires_at?: number;
}

/** Delete DCR clients that were never approved within a day. Returns how many went. */
export const pruneUnusedDcrClients = async (olderThanMs = 24 * 60 * 60 * 1000): Promise<number> => {
    const db = getDb();
    const cutoff = new Date(Date.now() - olderThanMs).toISOString();
    // registered (DCR) and metadata-URL (CIMD) apps alike: anyone can create either without signing in
    const { data: old } = await db.from("oauth_clients").select("client_id").in("kind", ["dcr", "cimd"]).lt("created_at", cutoff).limit(1000);
    if (!old?.length) return 0;
    const ids = old.map((r: { client_id: string }) => r.client_id);
    const { data: withGrant } = await db.from("oauth_grants").select("client_id").in("client_id", ids);
    const keep = new Set((withGrant ?? []).map((r: { client_id: string }) => r.client_id));
    const drop = ids.filter((id: string) => !keep.has(id));
    if (!drop.length) return 0;
    await db.from("oauth_clients").delete().in("client_id", drop);
    return drop.length;
};

export const registerClient = async (body: unknown): Promise<RegisteredClient> => {
    const parsed = OAuthClientMetadataSchema.safeParse(body ?? {});
    if (!parsed.success) throw new InvalidClientMetadataError(parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "));
    const meta = parsed.data;
    if (!meta.redirect_uris.length) throw new InvalidRedirectUriError("redirect_uris must list at least one URI");
    for (const uri of meta.redirect_uris) {
        const problem = redirectUriProblem(uri);
        if (problem) throw new InvalidRedirectUriError(problem);
    }
    const method = (meta.token_endpoint_auth_method ?? "client_secret_basic") as AuthMethod;
    if (!AUTH_METHODS.includes(method)) throw new InvalidClientMetadataError(`token_endpoint_auth_method must be one of ${AUTH_METHODS.join(", ")}`);
    const grants = meta.grant_types ?? ["authorization_code", "refresh_token"];
    if (grants.some((g) => g !== "authorization_code" && g !== "refresh_token")) {
        throw new InvalidClientMetadataError("Only the authorization_code and refresh_token grant types are supported");
    }
    if ((meta.response_types ?? ["code"]).some((r) => r !== "code")) throw new InvalidClientMetadataError("Only the code response type is supported");

    const db = getDb();
    const { count } = await db.from("oauth_clients").select("id", { count: "exact", head: true }).eq("kind", "dcr");
    if ((count ?? 0) >= MAX_DCR_CLIENTS) {
        await pruneUnusedDcrClients(0);
        const again = await db.from("oauth_clients").select("id", { count: "exact", head: true }).eq("kind", "dcr");
        if ((again.count ?? 0) >= MAX_DCR_CLIENTS) throw new TemporarilyUnavailableError("Too many registered apps. Revoke some on the MCP page first.");
    }

    const clientId = `mkt_client_${newSecret().slice(0, 24)}`;
    const secret = method === "none" ? undefined : newSecret("mkt_cs_");
    const { data, error } = await db.from("oauth_clients").insert({
        client_id: clientId,
        kind: "dcr",
        client_name: meta.client_name?.slice(0, 200) ?? null,
        client_uri: meta.client_uri ?? null,
        logo_uri: meta.logo_uri ?? null,
        redirect_uris: meta.redirect_uris,
        token_endpoint_auth_method: method,
        secret_hash: secret ? sha256Hex(secret) : null,
        metadata: meta,
    }).select("created_at").single();
    if (error) throw new Error(error.message);

    return {
        ...meta,
        grant_types: grants,
        response_types: ["code"],
        token_endpoint_auth_method: method,
        client_id: clientId,
        client_id_issued_at: Math.floor(new Date(data.created_at).getTime() / 1000),
        ...(secret ? { client_secret: secret, client_secret_expires_at: 0 } : {}),
    };
};

// ── CIMD ─────────────────────────────────────────────────────────────────────────────────────────────────────────

type MetadataFetcher = (url: string) => Promise<unknown>;

/** Fetch a client metadata document through the SSRF guard: public address, no redirects, 5 s, 64 kB. */
const defaultFetcher: MetadataFetcher = async (url) => {
    const res = await safeFetch(url, { headers: { accept: "application/json" } }, { maxRedirects: 0, timeoutMs: 5_000 });
    if (!res.ok) throw new Error(`the metadata document answered ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > CIMD_MAX_BYTES) throw new Error("the metadata document is too large");
    const text = await res.text();
    if (text.length > CIMD_MAX_BYTES) throw new Error("the metadata document is too large");
    return JSON.parse(text);
};

let fetcher: MetadataFetcher = defaultFetcher;

/** Metadata-URL apps kept at once (approved ones never count against it for long: unapproved ones are pruned). */
const CIMD_MAX_CLIENTS = 500;

/** Tests swap the network fetch; null puts the real one back. */
export const setClientMetadataFetcher = (fn: MetadataFetcher | null): void => {
    fetcher = fn ?? defaultFetcher;
};

const loadCimdClient = async (clientId: string): Promise<OAuthClientRow> => {
    const db = getDb();
    const { data: cached } = await db.from("oauth_clients").select("*").eq("client_id", clientId).maybeSingle();
    if (cached && cached.kind === "cimd" && cached.fetched_at && Date.now() - new Date(cached.fetched_at).getTime() < CIMD_CACHE_MS) {
        return cached as OAuthClientRow;
    }
    if (cached && cached.kind !== "cimd") throw new InvalidClientError("Unknown client");

    let doc: unknown;
    try {
        doc = await fetcher(clientId);
    } catch (e) {
        throw new InvalidClientError(`Could not read the client metadata document: ${e instanceof Error ? e.message : String(e)}`);
    }
    const parsed = OAuthClientMetadataSchema.safeParse(doc);
    if (!parsed.success) throw new InvalidClientError("The client metadata document is not valid");
    if ((doc as { client_id?: unknown }).client_id !== clientId) {
        throw new InvalidClientError("The client metadata document's client_id does not match its URL");
    }
    const meta = parsed.data;
    const method = meta.token_endpoint_auth_method ?? "none";
    if (method !== "none") throw new InvalidClientError("Clients identified by a metadata URL must use token_endpoint_auth_method none");
    if (!meta.redirect_uris.length) throw new InvalidClientError("The client metadata document lists no redirect_uris");
    for (const uri of meta.redirect_uris) {
        const problem = redirectUriProblem(uri);
        if (problem) throw new InvalidClientError(problem);
    }
    const row = {
        client_id: clientId,
        kind: "cimd",
        client_name: meta.client_name?.slice(0, 200) ?? null,
        client_uri: meta.client_uri ?? null,
        logo_uri: meta.logo_uri ?? null,
        redirect_uris: meta.redirect_uris,
        token_endpoint_auth_method: "none",
        secret_hash: null,
        metadata: meta,
        fetched_at: nowIso(),
    };
    if (!cached) {
        // a metadata URL anyone can make up adds a row: keep the number of apps never approved bounded
        const { count } = await db.from("oauth_clients").select("client_id", { count: "exact", head: true }).eq("kind", "cimd");
        if ((count ?? 0) >= CIMD_MAX_CLIENTS) {
            await pruneUnusedDcrClients(60 * 60 * 1000);
            const again = await db.from("oauth_clients").select("client_id", { count: "exact", head: true }).eq("kind", "cimd");
            if ((again.count ?? 0) >= CIMD_MAX_CLIENTS) throw new InvalidClientError("Too many apps are waiting to be approved. Try again later.");
        }
    }
    const { data, error } = await db.from("oauth_clients").upsert(row, { onConflict: "client_id" }).select("*").single();
    if (error) throw new Error(error.message);
    return data as OAuthClientRow;
};

/** The client for a client_id, fetching a CIMD document when needed. Throws InvalidClientError when unknown. */
export const getClient = async (clientId: unknown): Promise<OAuthClientRow> => {
    if (typeof clientId !== "string" || !clientId || clientId.length > 2000) throw new InvalidClientError("client_id is required");
    if (isCimdClientId(clientId)) return loadCimdClient(clientId);
    const { data } = await getDb().from("oauth_clients").select("*").eq("client_id", clientId).eq("kind", "dcr").maybeSingle();
    if (!data) throw new InvalidClientError("Unknown client");
    return data as OAuthClientRow;
};

/**
 * Client authentication at /oauth/token and /oauth/revoke: client_id (+ client_secret) in the form body, or HTTP Basic.
 * Public clients (method none) send only client_id.
 */
export const authenticateClient = async (body: Record<string, unknown>, authorization: string | undefined): Promise<OAuthClientRow> => {
    let clientId = typeof body.client_id === "string" ? body.client_id : undefined;
    let secret = typeof body.client_secret === "string" ? body.client_secret : undefined;
    if (authorization?.startsWith("Basic ")) {
        const decoded = Buffer.from(authorization.slice(6).trim(), "base64").toString("utf8");
        const i = decoded.indexOf(":");
        if (i > 0) {
            try {
                clientId = decodeURIComponent(decoded.slice(0, i));
                secret = decodeURIComponent(decoded.slice(i + 1));
            } catch {
                throw new InvalidClientError("The client credentials are not encoded correctly");
            }
        }
    }
    const client = await getClient(clientId);
    if (client.token_endpoint_auth_method !== "none") {
        if (!secret || !client.secret_hash || !safeEqual(sha256Hex(secret), client.secret_hash)) {
            throw new InvalidClientError("Client authentication failed");
        }
    }
    return client;
};

/** The redirect URI to use: the one asked for if registered (any port on loopback), or the only one registered. */
export const pickRedirectUri = (client: OAuthClientRow, requested: unknown): string | null => {
    if (typeof requested === "string" && requested) {
        return client.redirect_uris.some((r) => redirectUriMatches(requested, r)) ? requested : null;
    }
    return client.redirect_uris.length === 1 ? client.redirect_uris[0]! : null;
};
