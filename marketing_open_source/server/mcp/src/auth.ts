import type { Request, Response, NextFunction } from "express";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type { RequestCaller } from "../../config/src/scopes";
import { recordAuthFailure, refuseIfAuthBlocked } from "../../config/src/rateLimit";
import { verifyAccessToken } from "../../oauth/src/tokens";
import { oauthStatus, resourceMetadataUrl, resourceUrl } from "../../oauth/src/config";

const reply = (res: Response, status: number, message: string, wwwAuthenticate?: string) => {
    if (wwwAuthenticate) res.setHeader("WWW-Authenticate", wwwAuthenticate);
    res.status(status).json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null });
};

/**
 * Who is calling /mcp. MCP is OAuth only: the one accepted credential is
 * `Authorization: Bearer mkt_at_...`, an access token from server/oauth whose audience is exactly the /mcp URL.
 * x-api-key (MCP_API_KEY, the public key) and HS256 tokens are refused here; they work on the REST /v1 API only.
 * Returns null when nothing valid was sent.
 */
export const resolveMcpCaller = async (req: Request): Promise<RequestCaller | null> => {
    if (!oauthStatus().enabled) return null;
    const authz = req.headers.authorization;
    const bearer = authz?.startsWith("Bearer ") ? authz.slice(7).trim() : "";
    if (!bearer.startsWith("mkt_at_")) return null;
    const v = await verifyAccessToken(bearer, resourceUrl());
    // scopes stay empty: what an OAuth app may do is the tools ticked on its grant (checked per call in audit.ts)
    return v ? { kind: "oauth", scopes: [], clientId: v.clientId, subject: v.grantId, tools: v.tools } : null;
};

/** The Bearer challenge: points OAuth clients at the /mcp protected-resource metadata. */
const challenge = (extra: string[] = []): string => {
    const parts = [...extra];
    if (oauthStatus().enabled) {
        parts.push(`resource_metadata="${resourceMetadataUrl()}"`);
        parts.push('scope="mcp"');
    }
    return parts.length ? `Bearer ${parts.join(", ")}` : "Bearer";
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
            reply(res, 401, `Unauthorized: MCP needs OAuth sign-in, which is off on this server. ${status.reason}`, challenge());
            return;
        }
        if (req.headers.authorization || req.headers["x-api-key"]) {
            recordAuthFailure(req);
            const why = req.headers["x-api-key"] && !req.headers.authorization
                ? "API keys do not work on MCP; sign in with OAuth (the key is for the REST /v1 API)"
                : "the token is not a valid OAuth access token for this MCP URL";
            reply(res, 401, `Unauthorized: ${why}`, challenge(['error="invalid_token"']));
        } else {
            reply(res, 401, "Unauthorized: sign in with OAuth (add this URL to your MCP client and approve it on the consent page)", challenge());
        }
        return;
    }
    req.caller = caller;
    res.locals.caller = caller;
    (req as Request & { auth?: AuthInfo }).auth = authInfoFor(caller);
    next();
};
