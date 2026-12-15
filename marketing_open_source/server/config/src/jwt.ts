import { timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { env } from "./env";
import { isPublicApiKey } from "../../data/src/whatsapp/apiCredentials";

export interface JWTPayload {
    /** Set when the portal minted the token for the signed-in owner. */
    userId?: string;
    /** Set when the token came from the public POST /auth endpoint (API key login). */
    phoneNumber?: string;
    iat?: number;
    exp?: number;
}

/** Who a request acts as: the owner through the portal (token), or an API key holder. */
export type Caller =
    | { kind: "token"; payload: JWTPayload }
    | { kind: "api-key"; source: "mcp" | "public" };

// Extend Express Request type to include the caller
export interface AuthenticatedRequest extends Request {
    user?: JWTPayload;
    caller?: Caller;
}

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

/**
 * Work out who is calling. Accepts, in order:
 *  - `x-api-key: <key>` matching MCP_API_KEY, or the public WhatsApp API key stored in whatsapp_api_settings;
 *  - `Authorization: Bearer <token>`, an HS256 token signed with APP_SECRET.
 * Returns null when neither is present and valid.
 */
export const resolveCaller = async (req: Request): Promise<Caller | null> => {
    const provided = req.headers["x-api-key"];
    if (typeof provided === "string" && provided) {
        if (env.mcpApiKey && sameSecret(provided, env.mcpApiKey)) return { kind: "api-key", source: "mcp" };
        if (await isPublicApiKey(provided)) return { kind: "api-key", source: "public" };
    }

    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : undefined;
    if (token) {
        try {
            return { kind: "token", payload: verifyToken(token) };
        } catch {
            return null;
        }
    }
    return null;
};

/**
 * Express middleware: the request must carry a valid token or API key (see resolveCaller).
 */
export const authenticateJWT = (req: Request, res: Response, next: NextFunction): void => {
    resolveCaller(req)
        .then((caller) => {
            if (!caller) {
                const hasCredentials = Boolean(req.headers.authorization || req.headers["x-api-key"]);
                res.status(hasCredentials ? 403 : 401).json({
                    error: hasCredentials ? "Invalid or expired token" : "Authorization header missing",
                });
                return;
            }
            const authed = req as AuthenticatedRequest;
            authed.caller = caller;
            authed.user = caller.kind === "token" ? caller.payload : {};
            next();
        })
        .catch(() => {
            res.status(500).json({ error: "Could not check credentials" });
        });
};

/**
 * Like authenticateJWT, but also accepts `?token=` — for Server-Sent-Events streams opened by a browser
 * EventSource, which cannot set an Authorization header. Use it on GET streams only.
 */
export const authenticateJWTOrQuery = (req: Request, res: Response, next: NextFunction): void => {
    if (!req.headers.authorization && typeof req.query.token === "string") {
        req.headers.authorization = `Bearer ${req.query.token}`;
    }
    authenticateJWT(req, res, next);
};
