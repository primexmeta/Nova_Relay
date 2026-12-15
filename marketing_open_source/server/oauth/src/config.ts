// MCP OAuth settings. Imported by the Express server and by the Next consent page, so it reads only process.env.

import type { Scope } from "../../config/src/scopes";

export const ACCESS_TTL_S = 60 * 60; //              1 hour (D7)
export const REFRESH_TTL_S = 30 * 24 * 60 * 60; //   30 days, rotated on each use (D7)
export const CODE_TTL_S = 60;
export const REQUEST_TTL_S = 10 * 60; //             time to finish sign-in and consent
export const REFRESH_REUSE_GRACE_S = 60; //          a retried refresh inside this window gets the same pair

export const ACCESS_PREFIX = "mkt_at_";
export const REFRESH_PREFIX = "mkt_rt_";

/** Scopes a token can carry. */
export const TOKEN_SCOPES: Scope[] = ["read", "write", "admin"];
/** Picked on the consent screen unless the owner changes it. */
export const DEFAULT_SCOPES: Scope[] = ["read", "write"];
/** Advertised by the authorization server; offline_access is accepted and ignored (a refresh token is always issued). */
export const AS_SCOPES = ["read", "write", "admin", "offline_access"];

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

export const isLoopbackHost = (hostname: string): boolean =>
    LOOPBACK.has(hostname.toLowerCase()) || hostname.toLowerCase().endsWith(".localhost");

/**
 * The issuer: APP_PUBLIC_URL's origin, never the Host header. Falls back to http://localhost:PORT.
 * Clients must add the MCP server with this same host: a token for localhost does not work on 127.0.0.1.
 */
export const issuer = (): string => {
    const fallback = `http://localhost:${process.env.PORT?.trim() || "3000"}`;
    const raw = process.env.APP_PUBLIC_URL?.trim();
    if (!raw) return fallback;
    try {
        const u = new URL(raw);
        if (u.protocol !== "https:" && u.protocol !== "http:") return fallback;
        return `${u.protocol}//${u.host}`;
    } catch {
        return fallback;
    }
};

export const issuerIsLoopback = (): boolean => isLoopbackHost(new URL(issuer()).hostname);

/** Same rule as lib/auth/owner.ts devLoginEnabled (that file needs Next, so it is repeated here). */
const devLoginOn = (): boolean => process.env.NODE_ENV !== "production" && process.env.DEV_LOGIN === "1";

/**
 * Whether OAuth is offered at all.
 *  - A plain-http issuer is only allowed on localhost.
 *  - With dev sign-in on, anyone reaching a public URL could approve a client in one click, so OAuth stays off
 *    unless the issuer is loopback (D17).
 */
export const oauthStatus = (): { enabled: true } | { enabled: false; reason: string } => {
    const url = new URL(issuer());
    const loopback = isLoopbackHost(url.hostname);
    if (url.protocol !== "https:" && !loopback) {
        return { enabled: false, reason: "APP_PUBLIC_URL must be an https address (plain http is only allowed on localhost)." };
    }
    if (devLoginOn() && !loopback) {
        return { enabled: false, reason: "Dev sign-in (DEV_LOGIN=1) is on, so OAuth is only offered on a localhost address." };
    }
    return { enabled: true };
};

/** "https://x.com/mcp/crm/" -> "https://x.com/mcp/crm" */
export const normalizeResource = (value: string): string => value.trim().replace(/\/+$/, "");

/** The exact URL a token for one MCP server is bound to. */
export const resourceUrl = (serverName: string): string => `${issuer()}/mcp/${serverName}`;

/** The MCP server name inside a resource URL of this issuer, or null. */
export const serverNameOf = (resource: string): string | null => {
    const prefix = `${issuer()}/mcp/`;
    const r = normalizeResource(resource);
    if (!r.startsWith(prefix)) return null;
    const name = r.slice(prefix.length);
    return /^[a-z0-9_-]+$/i.test(name) ? name : null;
};

/** Where the protected-resource metadata for one MCP path lives, e.g. /mcp/crm. */
export const resourceMetadataUrl = (mcpPath: string): string =>
    `${issuer()}/.well-known/oauth-protected-resource${mcpPath.startsWith("/") ? mcpPath : `/${mcpPath}`}`;
