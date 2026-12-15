/**
 * lib/openapi/routes.ts is the one list of REST routes (F18). This fails when it and the mounted Express routes
 * disagree on method, path or scope, and checks /v1/openapi.json, /v1/me, /v1/outbox and /mcp/all (D2).
 * Throwaway DATA_DIR (tests/setup-data-dir.ts); nothing is sent.
 */
import { test, expect, describe, beforeAll, afterAll } from "vitest";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ROUTES, routeKey } from "../../lib/openapi/routes";
import { bearer, mintMcpToken } from "../oauthToken";

const KEY = "openapi-test-key";
process.env.MCP_API_KEY = KEY;

let httpServer: Server;
let base = "";
let app: any;

/** Every route mounted on the Express app: "METHOD /path" -> scope (null when the route has no scope guard). */
const mountedRoutes = (): Map<string, string | null> => {
    const out = new Map<string, string | null>();
    const walk = (stack: any[], prefix: string) => {
        for (const layer of stack) {
            if (layer.route) {
                const paths = Array.isArray(layer.route.path) ? layer.route.path : [layer.route.path];
                const methods = Object.keys(layer.route.methods).filter((m) => layer.route.methods[m] && m !== "_all");
                const scope = layer.route.stack.map((l: any) => l.handle?.requiredScope).find(Boolean) ?? null;
                for (const p of paths) for (const m of methods) out.set(`${m.toUpperCase()} ${(prefix + p).replace(/\/+$/, "") || "/"}`, scope);
            } else if (layer.handle?.stack) {
                const raw = layer.rawPath;
                walk(layer.handle.stack, prefix + (typeof raw === "string" && raw !== "/" ? raw : ""));
            }
        }
    };
    walk(app.router.stack, "");
    return out;
};

beforeAll(async () => {
    app = (await import("../../server/app")).default;
    await new Promise<void>((r) => { httpServer = app.listen(0, () => r()); });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
});

afterAll(async () => {
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

describe("REST route list", () => {
    test("every /v1 route is documented with its real scope, and every documented route exists", () => {
        const mounted = mountedRoutes();
        const api = [...mounted].filter(([k]) => k.split(" ")[1].startsWith("/v1") || k === "GET /health");
        const documented = new Map(ROUTES.filter((r) => r.path !== "/api/whatsapp/incoming").map((r) => [routeKey(r), r.scope]));

        expect(api.map(([k]) => k).filter((k) => !documented.has(k))).toEqual([]);
        expect([...documented.keys()].filter((k) => !mounted.has(k))).toEqual([]);
        expect(api.filter(([k, scope]) => documented.get(k) !== scope).map(([k, scope]) => `${k}: mounted ${scope}, documented ${documented.get(k)}`)).toEqual([]);
    });

    test("every /v1 route except auth and the spec needs a scope", () => {
        const open = [...mountedRoutes()].filter(([k, scope]) => k.split(" ")[1].startsWith("/v1") && !scope).map(([k]) => k);
        expect(open.sort()).toEqual(["GET /v1/openapi.json", "POST /v1/auth"]);
    });
});

describe("new platform routes", () => {
    test("GET /v1/openapi.json needs no credentials and lists every documented path", async () => {
        const res = await fetch(`${base}/v1/openapi.json`);
        expect(res.status).toBe(200);
        const spec: any = await res.json();
        expect(spec.openapi).toBe("3.1.0");
        expect(spec.components.securitySchemes.apiKey.name).toBe("x-api-key");
        const ops = Object.values(spec.paths).reduce((n: number, p: any) => n + Object.keys(p).length, 0);
        expect(ops).toBe(ROUTES.length);
        expect(spec.paths["/v1/audience/{id}"].delete["x-scope"]).toBe("admin");
    });

    test("GET /v1/me reports the caller and scopes", async () => {
        const res = await fetch(`${base}/v1/me`, { headers: { "x-api-key": KEY } });
        expect(await res.json()).toEqual({ kind: "api_key", scopes: ["read", "write", "admin"], public_routes_only: false });
        expect((await fetch(`${base}/v1/me`)).status).toBe(401);
    });

    test("GET /v1/outbox lists the queue and checks limit", async () => {
        const { getDb } = await import("../../lib/db");
        await getDb().from("whatsapp_inbox_messages").insert({ to_number: "+15550003333", message_body: "hi", status: "pending" });
        const res = await fetch(`${base}/v1/outbox?status=pending`, { headers: { "x-api-key": KEY } });
        const body: any = await res.json();
        expect(res.status).toBe(200);
        expect(body.count).toBe(1);
        expect(body.messages[0].to_number).toBe("+15550003333");
        expect((await fetch(`${base}/v1/outbox?limit=0`, { headers: { "x-api-key": KEY } })).status).toBe(400);
    });

    test("unknown /v1 path is a JSON 404", async () => {
        const res = await fetch(`${base}/v1/nope`, { headers: { "x-api-key": KEY } });
        expect(res.status).toBe(404);
        expect((await res.json()).error).toBe("not_found");
    });
});

describe("/mcp/all (D2)", () => {
    const listNames = async (name: string): Promise<string[]> => {
        const c = new McpClient({ name: `oa-${name}`, version: "1.0.0" });
        await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${name}`), { requestInit: { headers: bearer(await mintMcpToken(name)) } }));
        const names = (await c.listTools()).tools.map((t) => t.name);
        await c.close();
        return names;
    };

    test("serves exactly the tools of the four servers, and discovery lists it", async () => {
        const parts = await Promise.all(["whatsapp", "analytics", "crm", "automation"].map(listNames));
        const all = await listNames("all");
        const union = parts.flat();
        expect(new Set(union).size).toBe(union.length);
        expect([...all].sort()).toEqual([...union].sort());

        const discovery: any = await (await fetch(`${base}/mcp`)).json();
        expect(discovery.servers.map((s: any) => s.name)).toEqual(["whatsapp", "analytics", "crm", "automation", "all"]);
    });
});

describe("tools added by the integrator (T11, T20, T47, T65)", () => {
    test("favorite works without WhatsApp; the live ones fail cleanly when it is down", async () => {
        const { getDb } = await import("../../lib/db");
        await getDb().from("wa_conversations").insert({ chat_id: "15550004444@c.us", phone: "15550004444", name: "Fav Test" });
        const c = new McpClient({ name: "oa-extra", version: "1.0.0" });
        await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/whatsapp`), { requestInit: { headers: bearer(await mintMcpToken("whatsapp")) } }));
        const call = async (name: string, args: Record<string, unknown>) => (await c.callTool({ name, arguments: args })) as any;

        const fav = await call("wa_set_chat_favorite", { conversation_id: "15550004444@c.us", favorite: true });
        expect(fav.isError).toBeFalsy();
        expect(JSON.parse(fav.content[0].text).favorite).toBeTruthy();
        expect((await call("wa_set_chat_favorite", { conversation_id: "nope@c.us", favorite: true })).isError).toBe(true);

        expect((await call("wa_send_event", { chatId: "15550004444@c.us", name: "Launch", start: "not a date" })).isError).toBe(true);
        expect((await call("wa_list_groups", {})).isError).toBe(true);
        expect((await call("wa_refresh_contact", { conversation_id: "15550004444@c.us" })).isError).toBe(true);
        await c.close();
    });
});

describe("MCP page catalogue (lib/mcp-catalog.ts)", () => {
    test("lists exactly the tools each server shows in tools/list", async () => {
        const { MCP_SERVERS: catalog } = await import("../../lib/mcp-catalog");
        for (const server of catalog) {
            const c = new McpClient({ name: `cat-${server.name}`, version: "1.0.0" });
            await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${server.name}`), { requestInit: { headers: bearer(await mintMcpToken(server.name)) } }));
            const live = (await c.listTools()).tools.map((t) => t.name).sort();
            await c.close();
            expect({ server: server.name, tools: server.tools.map((t) => t.name).sort() }).toEqual({ server: server.name, tools: live });
        }
    });
});
