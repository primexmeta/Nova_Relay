// Authorization requests waiting on the consent screen, and the owner's answer. The Next consent page calls
// loadConsentRequest and decideConsent (after checking the owner is signed in), so this imports only lib/db.

import { getDb } from "../../../lib/db";
import { normalizeTools } from "../../../lib/mcp/catalogue";
import { CODE_TTL_S, REQUEST_TTL_S, TOKEN_SCOPES, isLoopbackHost, issuer } from "./config";
import { isoIn, newSecret, nowIso, sha256Hex } from "./crypto";
import { findConnection } from "./connections";

export interface NewAuthorizationRequest {
    client_id: string;
    redirect_uri: string;
    state: string | null;
    code_challenge: string;
    resource: string;
}

/** Store a checked request for 10 minutes; returns its id (unguessable, it rides in the consent URL). */
export const createAuthorizationRequest = async (req: NewAuthorizationRequest): Promise<string> => {
    const id = newSecret();
    const { error } = await getDb().from("oauth_authorization_requests").insert({
        id,
        client_id: req.client_id,
        redirect_uri: req.redirect_uri,
        state: req.state,
        code_challenge: req.code_challenge,
        code_challenge_method: "S256",
        scopes: TOKEN_SCOPES,
        resource: req.resource,
        expires_at: isoIn(REQUEST_TTL_S),
    });
    if (error) throw new Error(error.message);
    return id;
};

export interface ConsentView {
    id: string;
    client_id: string;
    client_name: string | null;
    client_uri: string | null;
    logo_uri: string | null;
    kind: "dcr" | "cimd";
    /** host of the client_id URL (cimd only) */
    client_id_host: string | null;
    redirect_host: string;
    /** every registered redirect goes to this computer */
    localhost_only: boolean;
    resource: string;
    expires_at: string;
    /** the app's current connection: Allow updates it instead of adding another */
    existing: { grant_id: string; tools: string[]; connected_at: string } | null;
}

const hostOf = (value: string): string => {
    try {
        const u = new URL(value);
        return u.host || `${u.protocol}//`;
    } catch {
        return value;
    }
};
const isLoopbackUri = (value: string): boolean => {
    try {
        const u = new URL(value);
        return isLoopbackHost(u.hostname);
    } catch {
        return false;
    }
};

export type ConsentLoad = { data: ConsentView } | { error: "not_found" | "expired" | "used" };

export const loadConsentRequest = async (id: string): Promise<ConsentLoad> => {
    if (!id || id.length > 200) return { error: "not_found" };
    const db = getDb();
    const { data: r } = await db.from("oauth_authorization_requests").select("*").eq("id", id).maybeSingle();
    if (!r) return { error: "not_found" };
    if (r.used_at) return { error: "used" };
    if (new Date(r.expires_at).getTime() <= Date.now()) return { error: "expired" };
    const { data: c } = await db.from("oauth_clients").select("*").eq("client_id", r.client_id).maybeSingle();
    if (!c) return { error: "not_found" };
    const redirects: string[] = c.redirect_uris ?? [];
    const existing = await findConnection(c.client_id, c.client_name ?? null, redirects);
    return {
        data: {
            id: r.id,
            client_id: c.client_id,
            client_name: c.client_name,
            client_uri: c.client_uri,
            logo_uri: c.logo_uri,
            kind: c.kind,
            client_id_host: c.kind === "cimd" ? hostOf(c.client_id) : null,
            redirect_host: hostOf(r.redirect_uri),
            localhost_only: redirects.length > 0 && redirects.every(isLoopbackUri),
            resource: r.resource,
            expires_at: r.expires_at,
            existing: existing ? { grant_id: existing.grant_id, tools: existing.tools, connected_at: existing.connected_at } : null,
        },
    };
};

const withParams = (base: string, params: Record<string, string | null | undefined>): string => {
    const u = new URL(base);
    for (const [k, v] of Object.entries(params)) if (v != null) u.searchParams.set(k, v);
    return u.toString();
};

/**
 * Approve or deny a request. The caller must already have checked the owner is signed in.
 * Returns where to send the browser: the app's redirect URI with `code` (or `error`), `state` and `iss`.
 */
export const decideConsent = async (
    id: string,
    decision: { approve: boolean; tools?: unknown }
): Promise<{ redirectTo: string } | { error: string }> => {
    const db = getDb();
    const tools = normalizeTools(decision.tools);
    // checked before the request is claimed, so the owner can fix it and press Allow again
    if (decision.approve && !tools.length) return { error: "Pick at least one tool." };

    // claim the request: only one answer, and only while it is fresh
    const { data: claimed, error } = await db.from("oauth_authorization_requests")
        .update({ used_at: nowIso() })
        .eq("id", id)
        .is("used_at", null)
        .gt("expires_at", nowIso())
        .select("*");
    if (error) return { error: error.message };
    const r = claimed?.[0];
    if (!r) return { error: "This sign-in request has expired or was already answered. Start again from the app." };

    const iss = issuer();
    if (!decision.approve) {
        return { redirectTo: withParams(r.redirect_uri, { error: "access_denied", error_description: "The owner declined the request", state: r.state, iss }) };
    }

    // one connection per app: approving again updates it (same client id, else same app name and redirect host)
    const { data: client } = await db.from("oauth_clients").select("client_name, redirect_uris").eq("client_id", r.client_id).maybeSingle();
    const found = await findConnection(r.client_id, client?.client_name ?? null, client?.redirect_uris ?? []);
    const at = nowIso();
    let grantId: string;
    if (found) {
        grantId = found.grant_id;
        const up = await db.from("oauth_grants").update({ tools, client_id: r.client_id, scopes: TOKEN_SCOPES, updated_at: at }).eq("id", grantId);
        if (up.error) return { error: up.error.message };
        // an app that registered again: tokens of its old registration stop working
        await db.from("oauth_tokens").update({ revoked_at: at }).eq("grant_id", grantId).neq("client_id", r.client_id).is("revoked_at", null);
    } else {
        const ins = await db.from("oauth_grants").insert({ client_id: r.client_id, resource: r.resource, scopes: TOKEN_SCOPES, tools }).select("id").single();
        if (ins.error) return { error: ins.error.message };
        grantId = ins.data.id as string;
    }

    const code = newSecret("mkt_ac_");
    const { error: codeError } = await db.from("oauth_authorization_codes").insert({
        code_hash: sha256Hex(code),
        grant_id: grantId,
        client_id: r.client_id,
        redirect_uri: r.redirect_uri,
        code_challenge: r.code_challenge,
        scopes: TOKEN_SCOPES,
        resource: r.resource,
        expires_at: isoIn(CODE_TTL_S),
    });
    if (codeError) return { error: codeError.message };
    return { redirectTo: withParams(r.redirect_uri, { code, state: r.state, iss }) };
};
