import type { Request, Response, NextFunction } from "express";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { RequestCaller } from "../../config/src/scopes";
import { recordAuthFailure, refuseIfAuthBlocked } from "../../config/src/rateLimit";
import { verifyAccessToken } from "../../oauth/src/tokens";
import { issuer, oauthStatus, resourceMetadataUrl } from "../../oauth/src/config";
import { toolScopeByName } from "./audit";

const reply = (res: Response, status: number, message: string, wwwAuthenticate?: string) => {
    if (wwwAuthenticate) res.setHeader("WWW-Authenticate", wwwAuthenticate);
    res.status(status).json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null });
};

/**
 * Who is calling /mcp. MCP is OAuth only: the one accepted credential is
 * `Authorization: Bearer mkt_at_...`, an access token from server/oauth whose audience is exactly this endpoint's URL.
 * x-api-key (MCP_API_KEY, the public key) and HS256 tokens are refused here; they work on the REST /v1 API only.
 * Returns null when nothing valid was sent.
 */
export const resolveMcpCaller = async (req: Request): Promise<RequestCaller | null> => {
    if (!oauthStatus().enabled) return null;
    const authz = req.headers.authorization;
    const bearer = authz?.startsWith("Bearer ") ? authz.slice(7).trim() : "";
    if (!bearer.startsWith("mkt_at_")) return null;
    const v = await verifyAccessToken(bearer, `${issuer()}${mcpPathOf(req)}`);
    return v ? { kind: "oauth", scopes: v.scopes, clientId: v.clientId, subject: v.grantId } : null;
};

/** "/mcp/crm/?x" -> "/mcp/crm" */
const mcpPathOf = (req: Request): string => ((req.originalUrl || req.url || "").split("?")[0] || "/").replace(/\/+$/, "") || "/";

/** The Bearer challenge: points OAuth clients at this endpoint's protected-resource metadata. */
const challenge = (req: Request, extra: string[] = []): string => {
    const parts = [...extra];
    if (oauthStatus().enabled) {
        parts.push(`resource_metadata="${resourceMetadataUrl(mcpPathOf(req))}"`);
        if (!extra.some((p) => p.startsWith("scope="))) parts.push('scope="read write"');
    }
    return parts.length ? `Bearer ${parts.join(", ")}` : "Bearer";
};

/** Tool names a JSON-RPC body calls (single message or batch). */
const calledTools = (body: unknown): string[] => {
    const msgs = Array.isArray(body) ? body : [body];
    return msgs
        .filter((m): m is { method: string; params?: { name?: unknown } } => Boolean(m && typeof m === "object" && (m as { method?: unknown }).method === "tools/call"))
        .map((m) => (typeof m.params?.name === "string" ? m.params.name : ""))
        .filter(Boolean);
};

/** The MCP SDK hands `req.auth` to every tool as `extra.authInfo`; the caller rides in `extra.caller`. */
export const authInfoFor = (caller: RequestCaller): AuthInfo => ({
    token: caller.kind,
    clientId: caller.clientId ?? caller.kind,
    scopes: [...caller.scopes],
    extra: { caller },
});

/** Read the caller back from a tool's `extra.authInfo`. Undefined when the transport had no auth (tests, stdio in-process). */
export const callerFromAuthInfo = (authInfo: AuthInfo | undefined): RequestCaller | undefined =>
    (authInfo?.extra?.caller as RequestCaller | undefined) ?? undefined;

/**
 * MCP authentication guard. Sets req.caller, res.locals.caller and req.auth.
 * Responses use the JSON-RPC error shape so MCP clients surface them cleanly.
 */
export const mcpAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (refuseIfAuthBlocked(req, res)) return;
    let caller: RequestCaller | null;
    try {
        caller = await resolveMcpCaller(req);
    } catch {
        caller = null;
    }
    if (!caller) {
        const status = oauthStatus();
        if (!status.enabled) {
            reply(res, 401, `Unauthorized: MCP needs OAuth sign-in, which is off on this server. ${status.reason}`, challenge(req));
            return;
        }
        if (req.headers.authorization || req.headers["x-api-key"]) {
            recordAuthFailure(req);
            const why = req.headers["x-api-key"] && !req.headers.authorization
                ? "API keys do not work on MCP; sign in with OAuth (the key is for the REST /v1 API)"
                : "the token is not a valid OAuth access token for this MCP server";
            reply(res, 401, `Unauthorized: ${why}`, challenge(req, ['error="invalid_token"']));
        } else {
            reply(res, 401, "Unauthorized: sign in with OAuth (add this URL to your MCP client and approve it on the consent page)", challenge(req));
        }
        return;
    }
    // OAuth step-up: a tools/call outside the token's scopes is refused here with 403, so the client can ask for more
    if (caller.kind === "oauth" && req.method === "POST") {
        const needed = calledTools(req.body).map((t) => toolScopeByName.get(t)).filter((s): s is NonNullable<typeof s> => Boolean(s));
        const missing = needed.find((s) => !caller!.scopes.includes(s));
        if (missing) {
            const scope = [...new Set([...caller.scopes, missing])].join(" ");
            reply(res, 403, `insufficient_scope: this needs the "${missing}" scope`, challenge(req, ['error="insufficient_scope"', `scope="${scope}"`]));
            return;
        }
    }
    req.caller = caller;
    res.locals.caller = caller;
    (req as Request & { auth?: AuthInfo }).auth = authInfoFor(caller);
    next();
};
