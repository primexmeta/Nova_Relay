import { timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction, RequestHandler } from "express";
import { env } from "./env";
import { isPublicApiKey, publicKeyFingerprint } from "../../data/src/whatsapp/apiCredentials";
import { ALL_SCOPES, refusePublicKeyOutsideAllowlist, requireScope, sendError, type RequestCaller, type Scope } from "./scopes";
import { recordAuthFailure, refuseIfAuthBlocked } from "./rateLimit";

export interface JWTPayload {
    /** Set when the portal minted the token for the signed-in owner. */
    userId?: string;
    /** Set when the token came from the public POST /auth endpoint (API key login). */
    phoneNumber?: string;
    /** /v1/auth tokens: fingerprint of the public key they were issued for (a regenerated key ends them) */
    kv?: string;
    iat?: number;
    exp?: number;
}

/** Who a request acts as. Kept as an alias for older imports. */
export type Caller = RequestCaller;

export interface AuthenticatedRequest extends Request {
    user?: JWTPayload;
}

/** Scopes for the public key and /v1/auth tokens. They are also held to PUBLIC_KEY_ROUTES. */
const PUBLIC_SCOPES: Scope[] = ["read", "write"];

/** Sign a 30-minute HS256 token with APP_SECRET (used by POST /auth). */
export const generateToken = (claims: Omit<JWTPayload, "iat" | "exp">): string =>
    jwt.sign(claims, env.appSecret, { algorithm: "HS256", expiresIn: "30m" });

/** Verify an HS256 token signed with APP_SECRET. It must say who it is for (userId or phoneNumber). */
export const verifyToken = (token: string): JWTPayload => {
    let payload: JWTPayload;
    try {
        payload = jwt.verify(token, env.appSecret, { algorithms: ["HS256"] }) as JWTPayload;
    } catch {
        throw new Error("Invalid or expired token");
    }
    const hasSubject =
        (typeof payload.userId === "string" && payload.userId.length > 0) ||
        (typeof payload.phoneNumber === "string" && payload.phoneNumber.length > 0);
    if (!hasSubject) throw new Error("Token has no subject");
    return payload;
};

const sameSecret = (a: string, b: string): boolean => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
};

/** MCP_API_KEY, read per request so a rotated key takes effect without a restart. */
export const currentMcpApiKey = (): string => process.env.MCP_API_KEY?.trim() || env.mcpApiKey;

/** True when `provided` is the owner key (MCP_API_KEY). */
export const isOwnerApiKey = (provided: string): boolean => {
    const key = currentMcpApiKey();
    return Boolean(key && provided && sameSecret(provided, key));
};

/** The caller an HS256 token stands for: userId = owner (all scopes), phoneNumber = public key limits. */
export const callerFromToken = (payload: JWTPayload): RequestCaller =>
    payload.userId
        ? { kind: "owner", scopes: [...ALL_SCOPES], subject: payload.userId }
        : { kind: "public_key", scopes: [...PUBLIC_SCOPES], subject: payload.phoneNumber };

/**
 * Work out who is calling /v1. Accepts, in order:
 *  - `x-api-key: <key>`: MCP_API_KEY (owner key, all scopes) or the public API key (public routes only);
 *  - `Authorization: Bearer <token>`: an HS256 token signed with APP_SECRET.
 * Returns null when neither is present and valid. /mcp uses its own rules (server/mcp/src/auth.ts).
 */
export const resolveCaller = async (req: Request): Promise<RequestCaller | null> => {
    const provided = req.headers["x-api-key"];
    if (typeof provided === "string" && provided) {
        if (isOwnerApiKey(provided)) return { kind: "api_key", scopes: [...ALL_SCOPES] };
        if (await isPublicApiKey(provided)) return { kind: "public_key", scopes: [...PUBLIC_SCOPES] };
    }

    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
    if (token) {
        try {
            const payload = verifyToken(token);
            // an API-key login token is only good while that key is the current one
            if (!payload.userId && (!payload.kv || payload.kv !== (await publicKeyFingerprint()))) return null;
            (req as AuthenticatedRequest).user = payload;
            return callerFromToken(payload);
        } catch {
            return null;
        }
    }
    return null;
};

/**
 * Express middleware: the request must carry a valid token or API key (see resolveCaller).
 * Sets req.caller. Public-key callers are refused outside the documented public routes.
 * Add requireScope(scope) after it, or use requireAuth(scope).
 */
export const authenticateJWT = (req: Request, res: Response, next: NextFunction): void => {
    if (refuseIfAuthBlocked(req, res)) return;
    resolveCaller(req)
        .then((caller) => {
            if (!caller) {
                const hasCredentials = Boolean(req.headers.authorization || req.headers["x-api-key"]);
                if (hasCredentials) {
                    recordAuthFailure(req);
                    sendError(res, 401, "invalid_token", "The API key or token is invalid or expired.");
                } else {
                    sendError(res, 401, "unauthorized", "Send x-api-key or Authorization: Bearer <token>.");
                }
                return;
            }
            req.caller = caller;
            const authed = req as AuthenticatedRequest;
            if (!authed.user) authed.user = {};
            if (refusePublicKeyOutsideAllowlist(req, res)) return;
            next();
        })
        .catch(() => {
            sendError(res, 500, "internal", "Could not check credentials.");
        });
};

/** authenticateJWT + requireScope(scope), for one route: router.post("/x", requireAuth("write"), handler) */
export const requireAuth = (scope: Scope): RequestHandler[] => [authenticateJWT, requireScope(scope)];

