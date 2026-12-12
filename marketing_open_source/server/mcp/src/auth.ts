import type { Request, Response, NextFunction } from "express";
import { verifyToken } from "../../config/src/jwt";
import { runInWorkspace } from "../../config/src/workspace";
import { soleWorkspaceId } from "../../supabase";

const sourceEnv: Record<string, string | undefined> =
    typeof Bun !== "undefined" && Bun.env ? Bun.env : process.env;

const unauthorized = (res: Response, message: string) =>
    res.status(401).json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null });

/**
 * MCP authentication guard. Every call acts on exactly one workspace. Accepts either:
 *  - `Authorization: Bearer <JWT>` — the same JWT used by the REST API; the workspace is in the token, or
 *  - `x-api-key: <MCP_API_KEY>`    — a dedicated key for MCP clients (if set). A key has no workspace of its own,
 *    so it is bound to MCP_API_KEY_WORKSPACE_ID, or to the only workspace on a single-workspace install.
 *    Otherwise it is refused: a key that could reach every workspace is not offered.
 *
 * Responses use JSON-RPC error shape so MCP clients surface them cleanly.
 */
export const mcpAuth = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const apiKey = sourceEnv["MCP_API_KEY"];
    if (apiKey) {
        const provided = req.headers["x-api-key"];
        if (typeof provided === "string" && provided === apiKey) {
            const workspaceId = sourceEnv["MCP_API_KEY_WORKSPACE_ID"] || (await soleWorkspaceId());
            if (!workspaceId) {
                unauthorized(res, "This API key is not bound to a workspace (set MCP_API_KEY_WORKSPACE_ID)");
                return;
            }
            res.locals.workspaceId = workspaceId;
            runInWorkspace(workspaceId, () => next());
            return;
        }
    }

    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;
    if (token) {
        try {
            const { workspaceId } = verifyToken(token);
            res.locals.workspaceId = workspaceId;
            runInWorkspace(workspaceId, () => next());
            return;
        } catch {
            // fall through to 401
        }
    }

    unauthorized(res, "Unauthorized: provide a Bearer JWT or x-api-key");
};
