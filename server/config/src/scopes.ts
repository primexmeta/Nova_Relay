import type { Request, Response, NextFunction } from "express";

// Who is calling /v1 or /mcp, and what they may do.
//   read  = look at anything
//   write = change things and send messages
//   admin = delete, block, leave, disconnect, change settings
// Scopes are independent: a caller with "admin" but not "read" cannot read. Owner callers get all three.

export const SCOPES = ["read", "write", "admin"] as const;
export type Scope = (typeof SCOPES)[number];
export const ALL_SCOPES: Scope[] = [...SCOPES];

/**
 * owner      = the dashboard's own userId token (signed in owner)
 * api_key    = x-api-key matching MCP_API_KEY (owner key, all scopes)
 * public_key = the public API key (phone_secret) or a phoneNumber token from POST /v1/auth; documented public routes only
 * oauth      = an OAuth access token (MCP only)
 */
export type CallerKind = "owner" | "api_key" | "public_key" | "oauth";

export interface RequestCaller {
    kind: CallerKind;
    scopes: Scope[];
    /** OAuth client id, when the caller is an OAuth client */
    clientId?: string;
    /** userId or phoneNumber from an HS256 token; MCP OAuth: the grant id */
    subject?: string;
    /** MCP OAuth: the tools ticked on the grant */
    tools?: string[];
}

declare global {
    // eslint-disable-next-line @typescript-eslint/no-namespace
    namespace Express {
        interface Request {
            /** set by authenticateJWT (/v1) or mcpAuth (/mcp) */
            caller?: RequestCaller;
        }
    }
}

export const isScope = (value: unknown): value is Scope => typeof value === "string" && (SCOPES as readonly string[]).includes(value);

/** "read write" or ["read","write"] -> known scopes only, no duplicates */
export const parseScopes = (value: string | string[] | undefined | null): Scope[] => {
    const parts = Array.isArray(value) ? value : String(value ?? "").split(/[\s,]+/);
    return [...new Set(parts.filter(isScope))];
};

export const hasScope = (caller: Pick<RequestCaller, "scopes"> | undefined | null, scope: Scope): boolean =>
    Boolean(caller && caller.scopes.includes(scope));

// The documented public routes (D4). The public key and /v1/auth phoneNumber tokens reach these and nothing else.
export const PUBLIC_KEY_ROUTES: readonly string[] = [
    "POST /v1/auth",
    "GET /v1/me",
    "POST /v1/message",
    "GET /v1/groups",
    "POST /v1/groups/send",
    "POST /v1/validate-number",
    "GET /v1/audience",
    "POST /v1/audience/upload-contacts",
];

/** "/v1/groups/send/?x=1" -> "/v1/groups/send" */
const routePath = (req: Request): string => {
    const raw = (req.originalUrl || req.url || "").split("?")[0] || "/";
    const trimmed = raw.replace(/\/+$/, "");
    return trimmed || "/";
};

export const isPublicKeyRoute = (req: Request): boolean => {
    const method = req.method === "HEAD" ? "GET" : req.method.toUpperCase();
    return PUBLIC_KEY_ROUTES.includes(`${method} ${routePath(req)}`);
};

/** JSON error body used by every /v1 route: { error: code, message: plain words } */
export const sendError = (res: Response, status: number, error: string, message: string): void => {
    res.status(status).json({ error, message });
};

/** 403 when a public-key caller is outside the public routes. Returns true when it answered. */
export const refusePublicKeyOutsideAllowlist = (req: Request, res: Response): boolean => {
    if (req.caller?.kind !== "public_key" || isPublicKeyRoute(req)) return false;
    sendError(res, 403, "forbidden", "The public API key only works on the documented public routes. Use the owner API key for this route.");
    return true;
};

/**
 * Express middleware: the caller (set by authenticateJWT) must hold `scope`.
 * Use after authenticateJWT, or use requireAuth(scope) from jwt.ts which does both.
 */
export const requireScope = (scope: Scope) => Object.assign(scopeGuard(scope), { requiredScope: scope });

const scopeGuard = (scope: Scope) => (req: Request, res: Response, next: NextFunction): void => {
    const caller = req.caller;
    if (!caller) {
        sendError(res, 401, "unauthorized", "Send x-api-key or Authorization: Bearer <token>.");
        return;
    }
    if (refusePublicKeyOutsideAllowlist(req, res)) return;
    if (!hasScope(caller, scope)) {
        res.setHeader("WWW-Authenticate", `Bearer error="insufficient_scope", scope="${scope}"`);
        sendError(res, 403, "insufficient_scope", `This needs the "${scope}" scope.`);
        return;
    }
    next();
};
