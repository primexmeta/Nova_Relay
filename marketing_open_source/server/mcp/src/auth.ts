import type { Request, Response, NextFunction } from "express";
import { resolveCaller } from "../../config/src/jwt";

const unauthorized = (res: Response, message: string) =>
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null });

/**
 * MCP authentication guard. Accepts either:
 *  - `Authorization: Bearer <token>` — an HS256 token signed with APP_SECRET (the portal's, or one from POST /v1/auth), or
 *  - `x-api-key: <key>`              — MCP_API_KEY (if set), or the public WhatsApp API key from the dashboard.
 *
 * Responses use JSON-RPC error shape so MCP clients surface them cleanly.
 */
export const mcpAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    let caller;
    try {
        caller = await resolveCaller(req);
    } catch {
        caller = null;
    }
    if (!caller) {
        unauthorized(res, "Unauthorized: provide a Bearer token or x-api-key");
        return;
    }
    res.locals.caller = caller;
    next();
};
