// Access and refresh tokens: code exchange (PKCE S256), refresh with rotation and reuse detection, revocation, and
// the check /mcp runs on every bearer token. Only SHA-256 hashes are stored.

import { getDb } from "../../../lib/db";
import { seal, open } from "../../../lib/secret-box";
import { normalizeTools } from "../../../lib/mcp/catalogue";
import {
    ACCESS_PREFIX,
    ACCESS_TTL_S,
    REFRESH_PREFIX,
    REFRESH_REUSE_GRACE_S,
    REFRESH_TTL_S,
    TOKEN_SCOPES,
    normalizeResource,
} from "./config";
import { isValidVerifier, isoIn, newSecret, nowIso, pkceChallenge, safeEqual, sha256Hex } from "./crypto";
import { InvalidGrantError, InvalidRequestError, InvalidTargetError } from "./errors";
import type { OAuthClientRow } from "./clients";

export interface TokenResponse {
    access_token: string;
    token_type: "Bearer";
    expires_in: number;
    refresh_token: string;
    scope: string;
}

interface TokenRow {
    id: string;
    kind: "access" | "refresh";
    grant_id: string;
    client_id: string;
    code_id: string | null;
    resource: string;
    scopes: string[];
    expires_at: string;
    rotated_at: string | null;
    reissue_enc: string | null;
    revoked_at: string | null;
    last_used_at: string | null;
}

const isPast = (iso: string | null | undefined): boolean => !iso || new Date(iso).getTime() <= Date.now();

const grantIsActive = async (grantId: string): Promise<boolean> => {
    const { data } = await getDb().from("oauth_grants").select("revoked_at").eq("id", grantId).maybeSingle();
    return Boolean(data && !data.revoked_at);
};

/** Revoke a grant and all its tokens (refresh-token reuse, a refresh token revoked by its app). */
const revokeGrantAndTokens = async (grantId: string): Promise<void> => {
    const at = nowIso();
    const db = getDb();
    await db.from("oauth_grants").update({ revoked_at: at }).eq("id", grantId).is("revoked_at", null);
    await db.from("oauth_tokens").update({ revoked_at: at }).eq("grant_id", grantId).is("revoked_at", null);
};

const issuePair = async (p: { grantId: string; clientId: string; resource: string; codeId?: string | null; parentId?: string | null }): Promise<TokenResponse> => {
    const access = newSecret(ACCESS_PREFIX);
    const refresh = newSecret(REFRESH_PREFIX);
    const common = { grant_id: p.grantId, client_id: p.clientId, resource: p.resource, scopes: TOKEN_SCOPES, code_id: p.codeId ?? null };
    const { error } = await getDb().from("oauth_tokens").insert([
        { ...common, kind: "access", token_hash: sha256Hex(access), expires_at: isoIn(ACCESS_TTL_S) },
        { ...common, kind: "refresh", token_hash: sha256Hex(refresh), expires_at: isoIn(REFRESH_TTL_S), parent_id: p.parentId ?? null },
    ]);
    if (error) throw new Error(error.message);
    await getDb().from("oauth_clients").update({ last_used_at: nowIso() }).eq("client_id", p.clientId);
    return { access_token: access, token_type: "Bearer", expires_in: ACCESS_TTL_S, refresh_token: refresh, scope: TOKEN_SCOPES.join(" ") };
};

/** grant_type=authorization_code */
export const exchangeCode = async (client: OAuthClientRow, params: Record<string, unknown>): Promise<TokenResponse> => {
    const code = typeof params.code === "string" ? params.code : "";
    if (!code) throw new InvalidRequestError("code is required");
    if (!isValidVerifier(params.code_verifier)) throw new InvalidRequestError("code_verifier is missing or malformed");
    const db = getDb();
    const { data: row } = await db.from("oauth_authorization_codes").select("*").eq("code_hash", sha256Hex(code)).maybeSingle();
    if (!row || row.client_id !== client.client_id) throw new InvalidGrantError("The authorization code is not valid");

    // single use: a second use revokes what the first one issued
    const { data: claimed } = await db.from("oauth_authorization_codes").update({ used_at: nowIso() }).eq("id", row.id).is("used_at", null).select("id");
    if (!claimed?.length) {
        await db.from("oauth_tokens").update({ revoked_at: nowIso() }).eq("code_id", row.id).is("revoked_at", null);
        throw new InvalidGrantError("The authorization code was already used");
    }
    if (isPast(row.expires_at)) throw new InvalidGrantError("The authorization code has expired");
    if (typeof params.redirect_uri === "string" && params.redirect_uri !== row.redirect_uri) {
        throw new InvalidGrantError("redirect_uri does not match the authorization request");
    }
    if (!safeEqual(pkceChallenge(params.code_verifier), row.code_challenge)) throw new InvalidGrantError("PKCE verification failed");
    if (typeof params.resource === "string" && params.resource && normalizeResource(params.resource) !== row.resource) {
        throw new InvalidTargetError("resource does not match the authorization request");
    }
    if (!(await grantIsActive(row.grant_id))) throw new InvalidGrantError("The connection was revoked");

    return issuePair({ grantId: row.grant_id, clientId: client.client_id, resource: row.resource, codeId: row.id });
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Inside the grace window: the same new pair again, if it was sealed in time. */
const reissued = async (id: string): Promise<TokenResponse | null> => {
    for (let i = 0; i < 10; i++) {
        const { data } = await getDb().from("oauth_tokens").select("reissue_enc, rotated_at").eq("id", id).maybeSingle();
        const plain = open(data?.reissue_enc);
        if (plain) return JSON.parse(plain) as TokenResponse;
        await sleep(100); // the first request may still be sealing it
    }
    return null;
};

/** grant_type=refresh_token: rotate. A refresh token reused after the 60-second grace revokes the whole grant. */
export const refreshTokens = async (client: OAuthClientRow, params: Record<string, unknown>): Promise<TokenResponse> => {
    const token = typeof params.refresh_token === "string" ? params.refresh_token : "";
    if (!token.startsWith(REFRESH_PREFIX)) throw new InvalidGrantError("The refresh token is not valid");
    const db = getDb();
    const { data } = await db.from("oauth_tokens").select("*").eq("token_hash", sha256Hex(token)).eq("kind", "refresh").maybeSingle();
    const row = data as TokenRow | null;
    if (!row || row.client_id !== client.client_id) throw new InvalidGrantError("The refresh token is not valid");
    if (row.revoked_at || isPast(row.expires_at)) throw new InvalidGrantError("The refresh token has expired or was revoked");
    if (!(await grantIsActive(row.grant_id))) throw new InvalidGrantError("The connection was revoked");
    if (typeof params.resource === "string" && params.resource && normalizeResource(params.resource) !== row.resource) {
        throw new InvalidTargetError("resource does not match the token");
    }

    // a scope param is accepted and ignored: the grant's ticked tools decide what the token may do

    const handleReuse = async (rotatedAt: string | null): Promise<TokenResponse> => {
        const age = rotatedAt ? (Date.now() - new Date(rotatedAt).getTime()) / 1000 : Infinity;
        if (age <= REFRESH_REUSE_GRACE_S) {
            const again = await reissued(row.id);
            if (again) return again;
        }
        await revokeGrantAndTokens(row.grant_id);
        throw new InvalidGrantError("The refresh token was already used; the connection has been revoked. Sign in again.");
    };

    if (row.rotated_at) return handleReuse(row.rotated_at);

    const rotatedAt = nowIso();
    const { data: claimed } = await db.from("oauth_tokens").update({ rotated_at: rotatedAt }).eq("id", row.id).is("rotated_at", null).select("id");
    if (!claimed?.length) {
        const { data: now } = await db.from("oauth_tokens").select("rotated_at").eq("id", row.id).maybeSingle();
        return handleReuse(now?.rotated_at ?? null);
    }
    const pair = await issuePair({ grantId: row.grant_id, clientId: client.client_id, resource: row.resource, codeId: row.code_id, parentId: row.id });
    await db.from("oauth_tokens").update({ reissue_enc: seal(JSON.stringify(pair)) }).eq("id", row.id);
    return pair;
};

/** RFC 7009. Unknown tokens and other clients' tokens are ignored (the endpoint always answers 200). */
export const revokeToken = async (client: OAuthClientRow, token: unknown): Promise<void> => {
    if (typeof token !== "string" || !token) throw new InvalidRequestError("token is required");
    const { data } = await getDb().from("oauth_tokens").select("id, kind, grant_id, client_id").eq("token_hash", sha256Hex(token)).maybeSingle();
    if (!data || data.client_id !== client.client_id) return;
    if (data.kind === "refresh") {
        await revokeGrantAndTokens(data.grant_id);
    } else {
        await getDb().from("oauth_tokens").update({ revoked_at: nowIso() }).eq("id", data.id).is("revoked_at", null);
    }
};

export interface VerifiedAccess {
    tokenId: string;
    grantId: string;
    clientId: string;
    scopes: string[];
    /** the tools ticked on the grant, read on every request so an edit applies at once */
    tools: string[];
    resource: string;
    expiresAt: number;
}

const lastTouched = new Map<string, number>();
const TOUCH_EVERY_MS = 60_000;

/** Note "last used" at most once a minute per token. */
const touch = (row: { id: string; grant_id: string }): void => {
    const now = Date.now();
    if ((lastTouched.get(row.id) ?? 0) > now - TOUCH_EVERY_MS) return;
    lastTouched.set(row.id, now);
    if (lastTouched.size > 5000) for (const [k, t] of lastTouched) if (t < now - TOUCH_EVERY_MS) lastTouched.delete(k);
    const at = new Date(now).toISOString();
    // the query builder runs only when awaited or then-ed, so `void` alone would never write
    void getDb().from("oauth_tokens").update({ last_used_at: at }).eq("id", row.id).then(undefined, () => undefined);
    void getDb().from("oauth_grants").update({ last_used_at: at }).eq("id", row.grant_id).then(undefined, () => undefined);
};

/**
 * The /mcp check: a live access token whose audience is exactly `audience` (the MCP URL) under an active grant.
 * Null for anything else, including a token for an old /mcp/<name> URL.
 */
export const verifyAccessToken = async (token: string, audience: string): Promise<VerifiedAccess | null> => {
    if (!token.startsWith(ACCESS_PREFIX)) return null;
    const { data } = await getDb().from("oauth_tokens").select("*").eq("token_hash", sha256Hex(token)).eq("kind", "access").maybeSingle();
    const row = data as TokenRow | null;
    if (!row || row.revoked_at || isPast(row.expires_at)) return null;
    if (row.resource !== normalizeResource(audience)) return null;
    const { data: grant } = await getDb().from("oauth_grants").select("revoked_at, tools").eq("id", row.grant_id).maybeSingle();
    if (!grant || grant.revoked_at) return null;
    touch(row);
    return {
        tokenId: row.id,
        grantId: row.grant_id,
        clientId: row.client_id,
        scopes: row.scopes ?? [],
        tools: normalizeTools(grant.tools ?? []),
        resource: row.resource,
        expiresAt: Math.floor(new Date(row.expires_at).getTime() / 1000),
    };
};
