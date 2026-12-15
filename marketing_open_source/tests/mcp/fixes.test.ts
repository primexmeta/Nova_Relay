/**
 * Fixes from the API/MCP proposal, against a throwaway database and no WhatsApp client (nothing is sent):
 *   F25/D16 one opt-out rule in the campaign worker, the API outbox and the legacy helpers (F5 normalising)
 *   F1/F8   the older upload-contacts / audience-list functions
 *   F2      automation settings saved when no row exists (MCP and the data function)
 *   F12     one-time 60-second QR stream tickets, ?token= no longer read
 *   F15     503 not_ready while WhatsApp is not connected
 *   F19     MCP sessions: 404 for unknown or someone else's session, idle expiry, Host check
 *
 * Run:  npx vitest run tests/mcp/fixes.test.ts
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import express, { type Request, type Response, type NextFunction } from "express";
import type { Server } from "http";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { bearer, mintMcpToken } from "../oauthToken";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-fixes-"));
process.env.DATA_DIR = tmp;
delete process.env.DATABASE_URL;
if (!process.env.APP_SECRET) process.env.APP_SECRET = "test-app-secret";
const KEY = "fixes-test-key";
process.env.MCP_API_KEY = KEY;
delete process.env.APP_PUBLIC_URL;

let httpServer: Server;
let base = "";
let port = 0;

const listen = async (app: express.Express): Promise<Server> =>
    new Promise((resolve) => {
        const s = app.listen(0, () => resolve(s));
    });

const v1 = async (method: string, p: string, opts: { body?: unknown; headers?: Record<string, string> } = {}) => {
    const res = await fetch(`${base}/v1${p}`, {
        method,
        headers: { ...(opts.body ? { "content-type": "application/json" } : {}), ...(opts.headers ?? { "x-api-key": KEY }) },
        body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const text = await res.text();
    let body: any = text;
    try {
        body = JSON.parse(text);
    } catch {
        /* text */
    }
    return { status: res.status, body };
};

const initBody = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } };
const mcpHeaders = { "content-type": "application/json", accept: "application/json, text/event-stream" };

/** Raw HTTP so the Host header can be set (fetch does not allow it). */
const rawPost = (p: string, headers: Record<string, string>, body: unknown): Promise<{ status: number; headers: http.IncomingHttpHeaders; text: string }> =>
    new Promise((resolve, reject) => {
        const data = JSON.stringify(body);
        const r = http.request({ host: "127.0.0.1", port, path: p, method: "POST", headers: { ...headers, "content-length": Buffer.byteLength(data) } }, (res) => {
            let text = "";
            res.on("data", (c) => (text += c));
            res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, text }));
        });
        r.on("error", reject);
        r.end(data);
    });

beforeAll(async () => {
    const { default: routes } = await import("../../server/routes");
    const { mountMcpServers } = await import("../../server/mcp");
    const app = express();
    app.use(express.json());
    app.use("/v1", routes);
    mountMcpServers(app, { getClient: () => null });
    httpServer = await listen(app);
    port = (httpServer.address() as { port: number }).port;
    base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

describe("one opt-out rule (F25, D16, F5)", () => {
    test("legacy helpers normalise numbers and read both lists; groups are exempt", async () => {
        const { isContactOptedOut, markContactOptedOut } = await import("../../server/data");
        const { getDb } = await import("../../lib/db");
        await markContactOptedOut("whatsapp", "+91 98111 00001");
        const { data: rows } = await getDb().from("opted_out_contacts").select("contact_identifier");
        expect(rows).toEqual([{ contact_identifier: "919811100001@c.us" }]);
        expect(await isContactOptedOut("whatsapp", "919811100001@c.us")).toBe(true);
        expect(await isContactOptedOut("whatsapp", "+919811100001")).toBe(true);
        expect(await isContactOptedOut("whatsapp", "919811100002@c.us")).toBe(false);
        expect(await isContactOptedOut("whatsapp", "120363000000000001@g.us")).toBe(false);

        // a dashboard unsubscribe counts too
        const { data: aud } = await getDb().from("whatsapp_audiences").insert({ name: "Unsub list" }).select().single();
        await getDb().from("whatsapp_audience_contacts").insert({ audience_id: aud.id, phone_number: "+919811100003", subscription_status: "unsubscribed" });
        expect(await isContactOptedOut("whatsapp", "919811100003@c.us")).toBe(true);
    });

    test("the campaign worker skips opted-out contacts and moves on", async () => {
        const { getDb } = await import("../../lib/db");
        const { getOldestActiveCampaignWithContact, markContactOptedOut } = await import("../../server/data");
        const db = getDb();
        const { data: aud } = await db.from("whatsapp_audiences").insert({ name: "Campaign list" }).select().single();
        const { data: tpl } = await db.from("whatsapp_templates").insert({ name: "T", message_body: "Hi {{name}}" }).select().single();
        const { data: stop } = await db.from("whatsapp_audience_contacts").insert({ audience_id: aud.id, phone_number: "+919822200001", name: "Stop" }).select().single();
        const { data: unsub } = await db.from("whatsapp_audience_contacts").insert({ audience_id: aud.id, phone_number: "+919822200002", name: "Unsub", subscription_status: "unsubscribed" }).select().single();
        const { data: ok } = await db.from("whatsapp_audience_contacts").insert({ audience_id: aud.id, phone_number: "+919822200003", name: "Ok" }).select().single();
        await markContactOptedOut("whatsapp", "919822200001@c.us");
        const { data: camp } = await db.from("whatsapp_campaigns").insert({ name: "C", status: "active", audience_id: aud.id, template_id: tpl.id }).select().single();
        for (const c of [stop, unsub, ok]) {
            await db.from("whatsapp_sending_log").insert({ campaign_id: camp.id, contact_id: c.id, status: "pending" });
            await new Promise((r) => setTimeout(r, 5)); // keep created_at order
        }

        const next = await getOldestActiveCampaignWithContact();
        expect(next.campaign?.id).toBe(camp.id);
        expect(next.contact?.id).toBe(ok.id); // read from whatsapp_audience_contacts
        const { data: logs } = await db.from("whatsapp_sending_log").select("contact_id, status, error_message").eq("campaign_id", camp.id);
        const byContact = new Map((logs ?? []).map((l: any) => [l.contact_id, l]));
        expect(byContact.get(stop.id)).toMatchObject({ status: "failed", error_message: "Not sent: the contact opted out" });
        expect(byContact.get(unsub.id)).toMatchObject({ status: "failed" });
        expect(byContact.get(ok.id)).toMatchObject({ status: "pending" });
        await db.from("whatsapp_campaigns").update({ status: "completed" }).eq("id", camp.id);
    });

    test("queued API messages to an opted-out number are never released; groups still are", async () => {
        const { getDb } = await import("../../lib/db");
        const { getInboxMessagesBeforeOneMinute, insertInboxMessage, markContactOptedOut } = await import("../../server/data");
        await markContactOptedOut("whatsapp", "+919833300001");
        const blocked = await insertInboxMessage({ to_number: "+919833300001", message_body: "promo" });
        const allowed = await insertInboxMessage({ to_number: "+919833300002", message_body: "hello" });
        const group = await insertInboxMessage({ to_number: "120363000000000002@g.us", message_body: "group" });
        const ready = await getInboxMessagesBeforeOneMinute();
        const ids = ready.map((m) => m.id);
        expect(ids).toContain(allowed!.id);
        expect(ids).toContain(group!.id);
        expect(ids).not.toContain(blocked!.id);
        const { data: row } = await getDb().from("whatsapp_inbox_messages").select("status, is_opted_out").eq("id", blocked!.id).single();
        expect(row).toEqual({ status: "failed", is_opted_out: true });
    });
});

describe("audiences (F1, F8, D15)", () => {
    test("the older upload-contacts function writes to the audience list and reports duplicates per row", async () => {
        const { insertMultipleContacts, getAllAudiences } = await import("../../server/data");
        const { getDb } = await import("../../lib/db");
        const { data: a } = await getDb().from("whatsapp_audiences").insert({ name: "A" }).select().single();
        const { data: b } = await getDb().from("whatsapp_audiences").insert({ name: "B" }).select().single();
        const first = await insertMultipleContacts([
            { phone_number: "+919844400001", name: "One", audience_id: a.id },
            { phone_number: "+919844400002", audience_id: a.id },
        ]);
        expect(first.success).toHaveLength(2);
        expect(first.failed).toHaveLength(0);
        // same number again in A fails for that row only; in B it is fine (D15)
        const second = await insertMultipleContacts([
            { phone_number: "+919844400001", audience_id: a.id },
            { phone_number: "+919844400001", audience_id: b.id },
        ]);
        expect(second.success).toHaveLength(1);
        expect(second.failed).toHaveLength(1);
        expect(second.failed[0]!.errorCode).toBe("duplicate_contact_found");
        expect(second.failed[0]!.error).toBe("Already in this audience");

        const audiences = await getAllAudiences();
        const listed = audiences.find((x) => x.id === a.id);
        expect(listed).toMatchObject({ is_group: false, contact_count: 2 });
    });
});

describe("automation settings with no row yet (F2)", () => {
    test("the data function and the MCP tool create the row", async () => {
        const { getDb } = await import("../../lib/db");
        const { upsertAutomationSettings, getAutomationSettings, upsertAiPromptConfig, getAiPromptConfig } = await import("../../server/data");
        await getDb().from("automation_settings").delete().eq("platform", "whatsapp");
        await getDb().from("ai_prompt_config").delete().eq("platform", "whatsapp");
        expect(await getAutomationSettings("whatsapp")).toBeNull();

        expect(await upsertAutomationSettings("whatsapp", { ai_reply_delay_seconds: 45 })).toBe(true);
        expect(await getAutomationSettings("whatsapp")).toMatchObject({ ai_reply_delay_seconds: 45, ai_enabled: false });
        expect(await upsertAiPromptConfig("whatsapp", { tone: "formal" })).toBe(true);
        expect(await getAiPromptConfig("whatsapp")).toMatchObject({ tone: "formal", response_length: "medium" });

        await getDb().from("automation_settings").delete().eq("platform", "whatsapp");
        const client = new McpClient({ name: "fixes-automation", version: "1.0.0" });
        await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/automation`), { requestInit: { headers: bearer(await mintMcpToken("automation")) } }));
        const r: any = await client.callTool({ name: "automation_update_settings", arguments: { conditional_enabled: true } });
        expect(r.isError).toBeFalsy();
        await client.close();
        expect(await getAutomationSettings("whatsapp")).toMatchObject({ conditional_enabled: true });
    });
});

describe("QR stream tickets (F12)", () => {
    test("a ticket works once, ?token= is ignored", async () => {
        const minted = await v1("POST", "/qr/ticket", { body: {} });
        expect(minted.status).toBe(200);
        expect(minted.body.expires_in).toBe(60);
        const ticket = minted.body.ticket as string;
        expect(ticket.length).toBeGreaterThan(30);

        const first = await v1("GET", `/qr/status?ticket=${encodeURIComponent(ticket)}`, { headers: {} });
        expect(first.status).toBe(200);
        expect(first.body).toHaveProperty("hasQR");
        const again = await v1("GET", `/qr/status?ticket=${encodeURIComponent(ticket)}`, { headers: {} });
        expect(again.status).toBe(401);
        expect(again.body.error).toBe("invalid_token");

        const { generateToken } = await import("../../server/config/src/jwt");
        const token = generateToken({ userId: "owner" });
        const viaQuery = await v1("GET", `/qr/status?token=${token}`, { headers: {} });
        expect(viaQuery.status).toBe(401);
        // the header still works
        const viaHeader = await v1("GET", "/qr/status", { headers: { authorization: `Bearer ${token}` } });
        expect(viaHeader.status).toBe(200);
    });

    test("tickets expire after 60 seconds", async () => {
        const minted = await v1("POST", "/qr/ticket", { body: {} });
        const realNow = Date.now;
        try {
            Date.now = () => realNow() + 61_000;
            const late = await v1("GET", `/qr/status?ticket=${encodeURIComponent(minted.body.ticket)}`, { headers: {} });
            expect(late.status).toBe(401);
        } finally {
            Date.now = realNow;
        }
    });
});

describe("WhatsApp not connected (F15)", () => {
    test("validate-number and groups answer 503 not_ready", async () => {
        const validate = await v1("POST", "/validate-number", { body: { phone_number: "+919800000000" } });
        expect(validate.status).toBe(503);
        expect(validate.body.error).toBe("not_ready");
        const groups = await v1("GET", "/groups");
        expect(groups.status).toBe(503);
        expect(groups.body.error).toBe("not_ready");
    });
});

describe("REST API key on the REST API page (F22)", () => {
    test("a generated key can be rotated and works at once; a key from .env cannot", async () => {
        const { mcpApiKeyInfo, rotateMcpApiKey } = await import("../../lib/secret");
        const { isOwnerApiKey } = await import("../../server/config/src/jwt");
        // from the environment: read-only
        expect(mcpApiKeyInfo()).toEqual({ key: KEY, source: "env" });
        expect(rotateMcpApiKey()).toHaveProperty("error");
        try {
            // generated into DATA_DIR/secrets.json
            delete process.env.MCP_API_KEY;
            const first = mcpApiKeyInfo();
            expect(first.source).toBe("generated");
            expect(first.key).toMatch(/^mcp_[0-9a-f]{48}$/);
            const rotated = rotateMcpApiKey() as { key: string };
            expect(rotated.key).not.toBe(first.key);
            expect(mcpApiKeyInfo()).toEqual({ key: rotated.key, source: "generated" });
            expect(isOwnerApiKey(rotated.key)).toBe(true);
            expect(isOwnerApiKey(first.key)).toBe(false);
            const saved = JSON.parse(fs.readFileSync(path.join(tmp, "secrets.json"), "utf8"));
            expect(saved.mcp_api_key).toBe(rotated.key);
        } finally {
            process.env.MCP_API_KEY = KEY;
        }
    });
});

describe("MCP sessions (F19)", () => {
    test("unknown session id gets 404", async () => {
        const crmAuth = bearer(await mintMcpToken("crm"));
        const res = await fetch(`${base}/mcp/crm`, {
            method: "POST",
            headers: { ...mcpHeaders, ...crmAuth, "mcp-session-id": "00000000-0000-0000-0000-000000000000" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }),
        });
        expect(res.status).toBe(404);
        const del = await fetch(`${base}/mcp/crm`, { method: "DELETE", headers: { ...crmAuth, "mcp-session-id": "nope" } });
        expect(del.status).toBe(404);
    });

    test("a Host that is not this server is refused", async () => {
        const crmAuth = bearer(await mintMcpToken("crm"));
        const bad = await rawPost("/mcp/crm", { ...mcpHeaders, ...crmAuth, host: "evil.example" }, initBody);
        expect(bad.status).toBe(403);
        const good = await rawPost("/mcp/crm", { ...mcpHeaders, ...crmAuth, host: `localhost:${port}` }, initBody);
        expect(good.status).toBe(200);
        expect(good.headers["mcp-session-id"]).toBeTruthy();
    });

    test("a session belongs to the caller who opened it, and ends after 30 idle minutes", async () => {
        const { mountMcpServers, MCP_SERVERS } = await import("../../server/mcp");
        const { MCP_SESSION_IDLE_MS } = await import("../../server/mcp/src/transport");
        // test auth: the caller is whoever x-test-user names
        const authenticate = (req: Request, _res: Response, next: NextFunction) => {
            req.caller = { kind: "oauth", scopes: ["read", "write", "admin"], clientId: String(req.headers["x-test-user"] ?? "") };
            next();
        };
        vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
        const app = express();
        app.use(express.json());
        mountMcpServers(app, { getClient: () => null, authenticate, servers: MCP_SERVERS.filter((s) => s.name === "analytics") });
        const server = await listen(app);
        const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/mcp/analytics`;
        try {
            const init = await fetch(url, { method: "POST", headers: { ...mcpHeaders, "x-test-user": "alice" }, body: JSON.stringify(initBody) });
            expect(init.status).toBe(200);
            const sid = init.headers.get("mcp-session-id")!;
            await init.text();
            const list = (user: string) =>
                fetch(url, {
                    method: "POST",
                    headers: { ...mcpHeaders, "x-test-user": user, "mcp-session-id": sid, "mcp-protocol-version": "2025-06-18" },
                    body: JSON.stringify({ jsonrpc: "2.0", id: 3, method: "tools/list" }),
                });
            const mine = await list("alice");
            expect(mine.status).toBe(200);
            await mine.text();
            const theirs = await list("mallory");
            expect(theirs.status).toBe(404);

            vi.advanceTimersByTime(MCP_SESSION_IDLE_MS + 61_000);
            const expired = await list("alice");
            expect(expired.status).toBe(404);
        } finally {
            vi.useRealTimers();
            await new Promise<void>((r) => server.close(() => r()));
        }
    });
});
