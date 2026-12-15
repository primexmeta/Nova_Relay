// Authorization requests waiting on the consent screen, and the owner's answer. The Next consent page calls
// loadConsentRequest and decideConsent (after checking the owner is signed in), so this imports only lib/db.

import { getDb } from "../../../lib/db";
import type { Scope } from "../../config/src/scopes";
import { CODE_TTL_S, REQUEST_TTL_S, TOKEN_SCOPES, isLoopbackHost, issuer, serverNameOf } from "./config";
import { isoIn, newSecret, nowIso, sha256Hex } from "./crypto";

export interface NewAuthorizationRequest {
    client_id: string;
    redirect_uri: string;
    state: string | null;
    code_challenge: string;
    scopes: Scope[];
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
        scopes: req.scopes,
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
    server: string | null;
    resource: string;
    requested_scopes: Scope[];
    expires_at: string;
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
            server: serverNameOf(r.resource),
            resource: r.resource,
            requested_scopes: (r.scopes ?? []) as Scope[],
            expires_at: r.expires_at,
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
    decision: { approve: boolean; scopes?: Scope[] }
): Promise<{ redirectTo: string } | { error: string }> => {
    const db = getDb();
    const scopes = [...new Set((decision.scopes ?? []).filter((s) => TOKEN_SCOPES.includes(s)))];
    if (decision.approve && !scopes.length) return { error: "Pick at least one permission." };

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

    // one grant per app and MCP server: approving again updates its scopes
    const { data: existing } = await db.from("oauth_grants").select("id").eq("client_id", r.client_id).eq("resource", r.resource).is("revoked_at", null).limit(1);
    let grantId: string | undefined = existing?.[0]?.id;
    if (grantId) {
        const up = await db.from("oauth_grants").update({ scopes }).eq("id", grantId);
        if (up.error) return { error: up.error.message };
    } else {
        const ins = await db.from("oauth_grants").insert({ client_id: r.client_id, resource: r.resource, scopes }).select("id").single();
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
        scopes,
        resource: r.resource,
        expires_at: isoIn(CODE_TTL_S),
    });
    if (codeError) return { error: codeError.message };
    return { redirectTo: withParams(r.redirect_uri, { code, state: r.state, iss }) };
};
