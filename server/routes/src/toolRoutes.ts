import { Router, type Request, type Response } from "express";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { Client as WhatsAppClient } from "whatsapp-web.js";
import { requireAuth } from "../../config/src/jwt";
import { hasScope, sendError, type Scope } from "../../config/src/scopes";
import { getIsClientReady, getWhatsAppClient } from "../../config";
import { buildMcpServer } from "../../mcp/src/server";
import { CATALOGUE, levelOf, toolInfo, type McpLevel } from "../../../lib/mcp/catalogue";

// Every MCP tool over REST, so the API can do whatever MCP can (group admin, WhatsApp labels, customer notes, contact
// details and the rest that have no route of their own):
//   GET  /v1/tools          the tools, with level and the scope each needs
//   POST /v1/tools/:name    run one; the JSON body is its arguments (the same as MCP's)
// The scope follows the tool's level: read -> read, create and edit -> write, delete -> admin.

const router = Router();

export const scopeForLevel = (level: McpLevel): Scope => (level === "read" ? "read" : level === "delete" ? "admin" : "write");

/** Tools that stay off the REST bridge: logging the number out has its own admin route (POST /v1/whatsapp/disconnect). */
const NOT_OVER_REST = new Set(["wa_disconnect"]);

type Bridge = { client: Client };
let bridge: Promise<Bridge> | undefined;

let getClient = (): WhatsAppClient | null => (getIsClientReady() ? getWhatsAppClient() : null);
/** Tests pass a fake WhatsApp client. */
export const setToolRoutesWhatsApp = (fn: () => WhatsAppClient | null): void => {
    getClient = fn;
};

const connect = (): Promise<Bridge> =>
    (bridge ??= (async () => {
        const server = buildMcpServer({ getClient: () => getClient(), serverKey: "api" });
        const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
        await server.connect(serverSide);
        const client = new Client({ name: "nova-relay-rest", version: "1.0.0" });
        await client.connect(clientSide);
        return { client };
    })().catch((e) => {
        bridge = undefined;
        throw e;
    }));

/** GET /tools  ?group= */
router.get("/", ...requireAuth("read"), (req: Request, res: Response) => {
    const group = typeof req.query.group === "string" ? req.query.group : undefined;
    const tools = CATALOGUE
        .filter((t) => !NOT_OVER_REST.has(t.name) && (!group || t.group === group))
        .map((t) => ({ name: t.name, title: t.title, group: t.group, level: t.level, scope: scopeForLevel(t.level), summary: t.summary }));
    res.json({ tools, total: tools.length });
});

/** POST /tools/:name  body = the tool's arguments */
router.post("/:name", ...requireAuth("read"), async (req: Request, res: Response) => {
    const name = String(req.params.name ?? "");
    const level = levelOf(name);
    if (!level || NOT_OVER_REST.has(name)) return sendError(res, 404, "not_found", `No tool ${name}. GET /v1/tools lists them.`);
    // An OAuth app has its own ticked tools and daily limits, which only /mcp applies.
    if (req.caller?.kind === "oauth") return sendError(res, 403, "forbidden", "OAuth apps run tools over /mcp");
    const scope = scopeForLevel(level);
    if (!hasScope(req.caller, scope)) return sendError(res, 403, "forbidden", `${toolInfo(name)?.title ?? name} needs the ${scope} scope`);
    const body = req.body ?? {};
    if (typeof body !== "object" || Array.isArray(body)) return sendError(res, 400, "invalid_input", "The body must be a JSON object of the tool's arguments");
    try {
        const { client } = await connect();
        const result = await client.callTool({ name, arguments: body as Record<string, unknown> });
        const parts = (result.content as { type: string; text?: string }[] | undefined) ?? [];
        const text = parts.filter((p) => p.type === "text").map((p) => p.text ?? "").join("\n");
        let data: unknown = result.structuredContent ?? text;
        if (data === text) {
            try { data = JSON.parse(text); } catch { /* plain text */ }
        }
        if (result.isError) return res.status(400).json({ error: "tool_error", message: typeof data === "string" ? data : text || "The tool failed" });
        res.json({ data });
    } catch (e) {
        sendError(res, 500, "internal", e instanceof Error ? e.message : String(e));
    }
});

export default router;
