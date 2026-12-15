// The owner's consents (grants) and the tokens under them. Also used by the dashboard (Connected apps panel), so it
// imports only lib/db.

import { getDb } from "../../../lib/db";
import { nowIso } from "./crypto";
import { serverNameOf } from "./config";

/** Revoke a grant and every token issued under it. */
export const revokeGrant = async (grantId: string): Promise<{ ok: true } | { error: string }> => {
    const db = getDb();
    const at = nowIso();
    const { data, error } = await db.from("oauth_grants").update({ revoked_at: at }).eq("id", grantId).is("revoked_at", null).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "No active connection with that id." };
    await db.from("oauth_tokens").update({ revoked_at: at }).eq("grant_id", grantId).is("revoked_at", null);
    return { ok: true };
};

export interface ConnectedApp {
    grant_id: string;
    client_id: string;
    client_name: string | null;
    logo_uri: string | null;
    kind: "dcr" | "cimd";
    /** host of the client_id URL (cimd) or of its first redirect URI (dcr) */
    client_host: string | null;
    resource: string;
    server: string | null;
    scopes: string[];
    connected_at: string;
    last_used_at: string | null;
}

const hostOf = (value: string | null | undefined): string | null => {
    if (!value) return null;
    try {
        return new URL(value).host || null;
    } catch {
        return null;
    }
};

/** Active grants, newest first, with the app's name. */
export const listConnectedApps = async (): Promise<{ data: ConnectedApp[] } | { error: string }> => {
    const db = getDb();
    const { data: grants, error } = await db.from("oauth_grants").select("*").is("revoked_at", null).order("created_at", { ascending: false }).limit(500);
    if (error) return { error: error.message };
    if (!grants?.length) return { data: [] };
    const ids = [...new Set(grants.map((g: { client_id: string }) => g.client_id))];
    const { data: clients } = await db.from("oauth_clients").select("client_id, client_name, logo_uri, kind, redirect_uris").in("client_id", ids);
    const byId = new Map((clients ?? []).map((c: { client_id: string }) => [c.client_id, c] as const));
    return {
        data: grants.map((g: { id: string; client_id: string; resource: string; scopes: string[] | null; created_at: string; last_used_at: string | null }) => {
            const c = byId.get(g.client_id) as { client_name: string | null; logo_uri: string | null; kind: "dcr" | "cimd"; redirect_uris: string[] | null } | undefined;
            return {
                grant_id: g.id,
                client_id: g.client_id,
                client_name: c?.client_name ?? null,
                logo_uri: c?.logo_uri ?? null,
                kind: c?.kind ?? "dcr",
                client_host: c?.kind === "cimd" ? hostOf(g.client_id) : hostOf(c?.redirect_uris?.[0]),
                resource: g.resource,
                server: serverNameOf(g.resource),
                scopes: g.scopes ?? [],
                connected_at: g.created_at,
                last_used_at: g.last_used_at,
            };
        }),
    };
};
