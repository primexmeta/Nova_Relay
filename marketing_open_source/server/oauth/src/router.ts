// The OAuth endpoints for the MCP servers:
//   GET  /.well-known/oauth-protected-resource[/mcp/<name>]  RFC 9728
//   GET  /.well-known/oauth-authorization-server              RFC 8414
//   POST /oauth/register                                      RFC 7591 (DCR)
//   GET  /oauth/authorize                                     checks the request, then the browser goes to /connect/consent
//   POST /oauth/token                                         code exchange and refresh (form-encoded)
//   POST /oauth/revoke                                        RFC 7009, always 200
// The SDK's mcpAuthRouter is not used: it hardcodes root paths and has no CIMD flag or `iss`.

import express, { Router, type Request, type Response, type NextFunction } from "express";
import { MCP_SERVERS } from "../../mcp/src/registry";
import { parseScopes } from "../../config/src/scopes";
import { createCounter } from "../../config/src/rateLimit";
import { log } from "../../config/src/logger";
import { AS_SCOPES, DEFAULT_SCOPES, TOKEN_SCOPES, issuer, normalizeResource, oauthStatus, resourceUrl, serverNameOf } from "./config";
import { authenticateClient, getClient, pickRedirectUri, registerClient } from "./clients";
import { createAuthorizationRequest } from "./requests";
import { exchangeCode, refreshTokens, revokeToken } from "./tokens";
import {
    OAuthError,
    InvalidRequestError,
    InvalidScopeError,
    InvalidTargetError,
    ServerError,
    TooManyRequestsError,
    UnsupportedGrantTypeError,
    UnsupportedResponseTypeError,
} from "./errors";
import { startOAuthCleanup } from "./cleanup";

/** MCP servers a token can be issued for; "all" is the one-connector server (D2). */
const serverNames = (): string[] => [...new Set([...MCP_SERVERS.map((s) => s.name), "all"])];

const ipOf = (req: Request): string => req.ip ?? req.socket?.remoteAddress ?? "unknown";

const limiter = (windowMs: number, max: number) => {
    const counter = createCounter({ windowMs, max });
    return (req: Request, res: Response, next: NextFunction) => {
        const wait = counter.hit(ipOf(req));
        if (!wait) return next();
        res.setHeader("Retry-After", String(wait));
        sendOAuthError(res, new TooManyRequestsError("Too many requests. Try again later."));
    };
};

const noStore = (res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
};

const statusFor = (e: OAuthError): number => {
    switch (e.errorCode) {
        case "invalid_client": return 401;
        case "too_many_requests": return 429;
        case "server_error": return 500;
        case "temporarily_unavailable": return 503;
        default: return 400;
    }
};

const sendOAuthError = (res: Response, error: unknown) => {
    const e = error instanceof OAuthError ? error : new ServerError("Internal server error");
    if (!(error instanceof OAuthError)) log.error(`[OAuth] ${error instanceof Error ? error.message : String(error)}`);
    noStore(res);
    res.status(statusFor(e)).json(e.toResponseObject());
};

/** 404 for every OAuth path while OAuth is off (D17, non-https issuer). */
const requireEnabled = (_req: Request, res: Response, next: NextFunction) => {
    const status = oauthStatus();
    if (status.enabled) return next();
    res.status(404).json({ error: "not_found", message: `OAuth is off: ${status.reason}` });
};

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** A small HTML page for errors that cannot go back to the app (unknown client, bad redirect URI). */
const errorPage = (res: Response, status: number, message: string) => {
    const safe = message.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
    res.status(status)
        .setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
        .type("html")
        .send(`<!doctype html><meta charset="utf-8"><title>Sign-in failed</title><body style="font-family:system-ui;max-width:32rem;margin:4rem auto;padding:0 1rem"><h1 style="font-size:1.25rem">This sign-in request cannot be used</h1><p>${safe}</p><p>Start again from the app you were connecting.</p></body>`);
};

export const protectedResourceMetadata = (serverName: string | null) => ({
    resource: serverName ? resourceUrl(serverName) : issuer(),
    authorization_servers: [issuer()],
    scopes_supported: TOKEN_SCOPES,
    bearer_methods_supported: ["header"],
    resource_name: serverName ? `Marketing AI MCP (${serverName})` : "Marketing AI MCP",
});

export const authorizationServerMetadata = () => {
    const iss = issuer();
    return {
        issuer: iss,
        authorization_endpoint: `${iss}/oauth/authorize`,
        token_endpoint: `${iss}/oauth/token`,
        registration_endpoint: `${iss}/oauth/register`,
        revocation_endpoint: `${iss}/oauth/revoke`,
        scopes_supported: AS_SCOPES,
        response_types_supported: ["code"],
        response_modes_supported: ["query"],
        grant_types_supported: ["authorization_code", "refresh_token"],
        code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
        revocation_endpoint_auth_methods_supported: ["none", "client_secret_post", "client_secret_basic"],
        client_id_metadata_document_supported: true,
        authorization_response_iss_parameter_supported: true,
    };
};

const redirectWithError = (res: Response, redirectUri: string, error: OAuthError, state: string | undefined) => {
    const u = new URL(redirectUri);
    u.searchParams.set("error", error.errorCode);
    u.searchParams.set("error_description", error.message);
    if (state) u.searchParams.set("state", state);
    u.searchParams.set("iss", issuer());
    res.redirect(302, u.toString());
};

const authorize = async (req: Request, res: Response) => {
    const p = { ...(req.query as Record<string, unknown>), ...((req.body ?? {}) as Record<string, unknown>) };
    res.setHeader("Cache-Control", "no-store");

    // 1. client and redirect URI: errors here are shown, never sent to an unchecked address
    let client;
    try {
        client = await getClient(p.client_id);
    } catch (e) {
        return errorPage(res, 400, e instanceof Error ? e.message : "Unknown client");
    }
    const redirectUri = pickRedirectUri(client, p.redirect_uri);
    if (!redirectUri) return errorPage(res, 400, "The redirect_uri is not registered for this app.");
    const state = str(p.state);

    // 2. everything else: errors go back to the app
    try {
        if (p.response_type !== "code") throw new UnsupportedResponseTypeError("response_type must be code");
        const challenge = str(p.code_challenge);
        if (!challenge || !/^[A-Za-z0-9\-_]{43,128}$/.test(challenge)) throw new InvalidRequestError("code_challenge is required (PKCE)");
        if (p.code_challenge_method !== "S256") throw new InvalidRequestError("code_challenge_method must be S256");

        const askedRaw = (str(p.scope) ?? "").split(/\s+/).filter(Boolean);
        const unknown = askedRaw.filter((s) => !AS_SCOPES.includes(s));
        if (unknown.length) throw new InvalidScopeError(`Unknown scope: ${unknown.join(", ")}`);
        const asked = parseScopes(askedRaw);
        const scopes = asked.length ? asked : DEFAULT_SCOPES;

        const resourceRaw = str(p.resource);
        if (!resourceRaw) throw new InvalidTargetError(`resource is required: the MCP server URL, e.g. ${resourceUrl("whatsapp")}`);
        const resource = normalizeResource(resourceRaw);
        const name = serverNameOf(resource);
        if (!name || !serverNames().includes(name)) {
            throw new InvalidTargetError(`resource must be one of this app's MCP server URLs, e.g. ${resourceUrl("whatsapp")}`);
        }

        const id = await createAuthorizationRequest({
            client_id: client.client_id,
            redirect_uri: redirectUri,
            state: state ?? null,
            code_challenge: challenge,
            scopes,
            resource,
        });
        // Not signed in? The dashboard guard sends the browser to /login and back here.
        res.redirect(302, `/connect/consent?req=${encodeURIComponent(id)}`);
    } catch (e) {
        const err = e instanceof OAuthError ? e : new ServerError("Internal server error");
        if (!(e instanceof OAuthError)) log.error(`[OAuth] authorize: ${e instanceof Error ? e.message : String(e)}`);
        redirectWithError(res, redirectUri, err, state);
    }
};

const token = async (req: Request, res: Response) => {
    noStore(res);
    try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const client = await authenticateClient(body, req.headers.authorization);
        let result;
        if (body.grant_type === "authorization_code") result = await exchangeCode(client, body);
        else if (body.grant_type === "refresh_token") result = await refreshTokens(client, body);
        else throw new UnsupportedGrantTypeError("grant_type must be authorization_code or refresh_token");
        res.status(200).json(result);
    } catch (e) {
        sendOAuthError(res, e);
    }
};

const revoke = async (req: Request, res: Response) => {
    noStore(res);
    try {
        const body = (req.body ?? {}) as Record<string, unknown>;
        const client = await authenticateClient(body, req.headers.authorization);
        await revokeToken(client, body.token);
        res.status(200).end();
    } catch (e) {
        // RFC 7009: bad client is an error; anything about the token itself still answers 200
        if (e instanceof OAuthError && (e.errorCode === "invalid_client" || e.errorCode === "invalid_request")) return sendOAuthError(res, e);
        log.error(`[OAuth] revoke: ${e instanceof Error ? e.message : String(e)}`);
        res.status(200).end();
    }
};

const register = async (req: Request, res: Response) => {
    noStore(res);
    try {
        res.status(201).json(await registerClient(req.body));
    } catch (e) {
        sendOAuthError(res, e);
    }
};

/** Mount before the MCP servers. Also starts the hourly cleanup. */
export const createOAuthRouter = (): Router => {
    const router = Router();
    const form = express.urlencoded({ extended: false, limit: "64kb" });
    const json = express.json({ limit: "64kb" });

    router.get("/.well-known/oauth-protected-resource", requireEnabled, (_req, res) => {
        res.json(protectedResourceMetadata(null));
    });
    router.get("/.well-known/oauth-protected-resource/mcp/:name", requireEnabled, (req, res) => {
        const name = String(req.params.name);
        if (!serverNames().includes(name)) {
            res.status(404).json({ error: "not_found", message: `No MCP server named ${name}` });
            return;
        }
        res.json(protectedResourceMetadata(name));
    });
    router.get("/.well-known/oauth-authorization-server", requireEnabled, (_req, res) => {
        res.json(authorizationServerMetadata());
    });

    router.post("/oauth/register", requireEnabled, limiter(60 * 60 * 1000, 20), json, register);
    router.get("/oauth/authorize", requireEnabled, limiter(60_000, 60), authorize);
    router.post("/oauth/authorize", requireEnabled, limiter(60_000, 60), form, authorize);
    router.post("/oauth/token", requireEnabled, limiter(60_000, 120), form, token);
    router.post("/oauth/revoke", requireEnabled, limiter(60_000, 120), form, revoke);
    router.all(["/oauth/token", "/oauth/revoke", "/oauth/register"], (_req, res) => {
        res.setHeader("Allow", "POST");
        res.status(405).json({ error: "invalid_request", error_description: "Use POST" });
    });

    startOAuthCleanup();
    return router;
};

