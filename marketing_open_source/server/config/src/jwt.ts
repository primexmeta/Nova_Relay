import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";
import { env } from "./env";
import { runInWorkspace } from "./workspace";

export interface JWTPayload {
    /** The workspace every request made with this token acts on. */
    workspaceId: string;
    /** Set when the dashboard minted the token on behalf of a signed-in member. */
    userId?: string;
    role?: "owner" | "admin" | "member";
    /** Set when the token came from the public /auth endpoint (API key login). */
    phoneNumber?: string;
    iat?: number;
    exp?: number;
}

// Extend Express Request type to include user property
export interface AuthenticatedRequest extends Request {
    user?: JWTPayload;
}

/**
 * Generate JWT token
 * @param claims - the workspace (and who is acting) to encode in the token
 * @returns JWT token string
 */
export const generateToken = (claims: Omit<JWTPayload, "iat" | "exp">): string => {
    return jwt.sign(
        claims,
        env.jwtSecret,
        { expiresIn: "30m" } // Token expires in 30 min
    );
};

/**
 * Verify JWT token
 * @param token - The token to verify
 * @returns Decoded payload if valid
 */
export const verifyToken = (token: string): JWTPayload => {
    let payload: JWTPayload;
    try {
        payload = jwt.verify(token, env.jwtSecret) as JWTPayload;
    } catch (error) {
        throw new Error("Invalid or expired token");
    }
    // A token with no workspace (issued before workspaces existed) must not act on anything.
    if (typeof payload.workspaceId !== "string" || !payload.workspaceId) {
        throw new Error("Token has no workspace");
    }
    return payload;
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

/** Owners and admins (and API-key logins, which are admin-equivalent) may change a workspace's connection. */
export const requireWorkspaceAdmin = (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as AuthenticatedRequest).user;
    if (user && (user.phoneNumber || user.role === "owner" || user.role === "admin")) {
        next();
        return;
    }
    res.status(403).json({ error: "Only a workspace owner or admin can do this" });
};

/**
 * Express middleware to authenticate requests using JWT
 * Expects Authorization header with Bearer token
 */
export const authenticateJWT = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        res.status(401).json({ error: "Authorization header missing" });
        return;
    }

    const token = authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
        res.status(401).json({ error: "Token missing" });
        return;
    }

    try {
        const decoded = verifyToken(token);
        // Attach decoded payload to request, and run the rest of the request inside its workspace
        (req as AuthenticatedRequest).user = decoded;
        runInWorkspace(decoded.workspaceId, () => next());
    } catch (error) {
        res.status(403).json({ error: "Invalid or expired token" });
    }
};
