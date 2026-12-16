// Connected apps on the MCP endpoint: one active grant per app, holding the tools the owner ticked for it.
// The dashboard (MCP page) and the consent page use this too, so it imports only lib/db and the catalogue.

import { getDb } from "../../../lib/db";
import { normalizeTools } from "../../../lib/mcp/catalogue";
import { nowIso } from "./crypto";
import { resourceUrl } from "./config";

export interface McpConnection {
    grant_id: string;
    client_id: string;
    client_name: string | null;
    logo_uri: string | null;
    kind: "dcr" | "cimd";
    /** host of the client_id URL (cimd) or of its first redirect URI (dcr) */
    client_host: string | null;
    /** catalogue tool names ticked for this app */
    tools: string[];
    connected_at: string;
    updated_at: string;
    last_used_at: string | null;
    /** changes let through for this app today (UTC) */
    changes_today: number;
}

type GrantRow = { id: string; client_id: string; tools: string[] | null; created_at: string; updated_at: string | null; last_used_at: string | null };
type ClientRow = { client_id: string; client_name: string | null; logo_uri: string | null; kind: "dcr" | "cimd"; redirect_uris: string[] | null };

const hostOf = (value: string | null | undefined): string | null => {
    if (!value) return null;
    try {
        return new URL(value).host || null;
    } catch {
        return null;
    }
};

const today = (): string => new Date().toISOString().slice(0, 10);

/** Grants with their app's name and today's change count. */
const describe = async (grants: GrantRow[]): Promise<McpConnection[]> => {
    if (!grants.length) return [];
    const db = getDb();
    const ids = [...new Set(grants.map((g) => g.client_id))];
    const { data: clients } = await db.from("oauth_clients").select("client_id, client_name, logo_uri, kind, redirect_uris").in("client_id", ids);
    const byId = new Map(((clients ?? []) as ClientRow[]).map((c) => [c.client_id, c] as const));
    const { data: usage } = await db.from("mcp_usage").select("connection_key, changes").eq("day", today()).in("connection_key", grants.map((g) => g.id));
    const changes = new Map(((usage ?? []) as { connection_key: string; changes: number }[]).map((u) => [u.connection_key, u.changes] as const));
    return grants.map((g) => {
        const c = byId.get(g.client_id);
        return {
            grant_id: g.id,
            client_id: g.client_id,
            client_name: c?.client_name ?? null,
            logo_uri: c?.logo_uri ?? null,
            kind: c?.kind ?? "dcr",
            client_host: c?.kind === "cimd" ? hostOf(g.client_id) : hostOf(c?.redirect_uris?.[0]),
            tools: normalizeTools(g.tools ?? []),
            connected_at: g.created_at,
            updated_at: g.updated_at ?? g.created_at,
            last_used_at: g.last_used_at,
            changes_today: changes.get(g.id) ?? 0,
        };
    });
};

const activeGrants = async (): Promise<{ data: GrantRow[] } | { error: string }> => {
    const { data, error } = await getDb()
        .from("oauth_grants")
        .select("id, client_id, tools, created_at, updated_at, last_used_at")
        .eq("resource", resourceUrl())
        .is("revoked_at", null)
        .order("created_at", { ascending: false })
        .limit(500);
    if (error) return { error: error.message };
    return { data: (data ?? []) as GrantRow[] };
};

/** Active connections on /mcp, newest first. */
export const listConnections = async (): Promise<{ data: McpConnection[] } | { error: string }> => {
    const grants = await activeGrants();
    if ("error" in grants) return grants;
    return { data: await describe(grants.data) };
};

export const getConnection = async (grantId: string): Promise<McpConnection | null> => {
    if (!grantId) return null;
    const { data } = await getDb()
        .from("oauth_grants")
        .select("id, client_id, tools, created_at, updated_at, last_used_at")
        .eq("id", grantId)
        .eq("resource", resourceUrl())
        .is("revoked_at", null)
        .maybeSingle();
    return data ? ((await describe([data as GrantRow]))[0] ?? null) : null;
};

/** Where an app's sign-in answers go: the host of each redirect URI (any loopback address counts as one). */
const redirectHosts = (uris: string[] | null | undefined): Set<string> => {
    const out = new Set<string>();
    for (const u of uris ?? []) {
        try {
            const h = new URL(u).hostname.replace(/^\[|\]$/g, "").toLowerCase();
            out.add(h === "localhost" || h === "::1" || /^127\./.test(h) ? "loopback" : h);
        } catch {
            /* not a URL: matches nothing */
        }
    }
    return out;
};

/**
 * The connection an app already has: the same client id, or else the same app name AND the same redirect host
 * (newest first). An app that registers itself afresh each time (Claude Code, Inspector) still lands on the connection
 * the owner already made. A name alone never matches: anyone can register a client called "Claude Code", and taking
 * over that connection's tools needs the answer to go where the real app's answers went.
 */
export const findConnection = async (clientId: string, clientName: string | null, redirectUris?: string[]): Promise<McpConnection | null> => {
    const grants = await activeGrants();
    if ("error" in grants || !grants.data.length) return null;
    const byClient = grants.data.find((g) => g.client_id === clientId);
    if (byClient) return (await describe([byClient]))[0] ?? null;
    const name = (clientName ?? "").trim().toLowerCase();
    const hosts = redirectHosts(redirectUris);
    if (!name || !hosts.size) return null;
    const ids = [...new Set(grants.data.map((g) => g.client_id))];
    const { data: clients } = await getDb().from("oauth_clients").select("client_id, client_name, redirect_uris").in("client_id", ids);
    const sameApp = new Set(
        ((clients ?? []) as { client_id: string; client_name: string | null; redirect_uris: string[] | null }[])
            .filter((c) => (c.client_name ?? "").trim().toLowerCase() === name)
            .filter((c) => {
                const theirs = redirectHosts(c.redirect_uris);
                return theirs.size > 0 && [...hosts].every((h) => theirs.has(h));
            })
            .map((c) => c.client_id)
    );
    const match = grants.data.find((g) => sameApp.has(g.client_id));
    return match ? ((await describe([match]))[0] ?? null) : null;
};

/** Change the tools one app may use. Takes effect on its next request. */
export const saveConnectionTools = async (grantId: string, tools: unknown): Promise<{ data: McpConnection } | { error: string }> => {
    const picked = normalizeTools(tools);
    if (!picked.length) return { error: "Pick at least one tool." };
    const { data, error } = await getDb()
        .from("oauth_grants")
        .update({ tools: picked, updated_at: nowIso() })
        .eq("id", grantId)
        .eq("resource", resourceUrl())
        .is("revoked_at", null)
        .select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "No active connection with that id." };
    const conn = await getConnection(grantId);
    return conn ? { data: conn } : { error: "No active connection with that id." };
};

/** Revoke a connection and every token issued under it. */
export const revokeConnection = async (grantId: string): Promise<{ ok: true } | { error: string }> => {
    const db = getDb();
    const at = nowIso();
    const { data, error } = await db.from("oauth_grants").update({ revoked_at: at }).eq("id", grantId).is("revoked_at", null).select("id");
    if (error) return { error: error.message };
    if (!data?.length) return { error: "No active connection with that id." };
    await db.from("oauth_tokens").update({ revoked_at: at }).eq("grant_id", grantId).is("revoked_at", null);
    return { ok: true };
};

/** Old name, kept for callers that still use it. */
export const revokeGrant = revokeConnection;
