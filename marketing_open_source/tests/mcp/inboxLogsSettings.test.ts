/**
 * Inbox reads, logs and settings: /v1 routes and their MCP tools against a throwaway database.
 * No WhatsApp client and no message is sent.
 *
 * Run:  npx vitest run tests/mcp/inboxLogsSettings.test.ts
 */
import { test, expect, describe, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { bearer, mintMcpToken } from "../oauthToken";

// a scratch database, set before any backend module loads
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-ils-"));
process.env.DATA_DIR = tmp;
delete process.env.DATABASE_URL;
if (!process.env.APP_SECRET) process.env.APP_SECRET = "test-app-secret";
const KEY = "ils-test-key";
process.env.MCP_API_KEY = KEY;

let httpServer: Server;
let base = "";
let wa: McpClient;
let analytics: McpClient;
let convId = "";

const connect = async (name: string) => {
    const c = new McpClient({ name: `ils-${name}`, version: "1.0.0" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/${name}`), { requestInit: { headers: bearer(await mintMcpToken(name)) } }));
    return c;
};

const call = async (client: McpClient, name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client.callTool({ name, arguments: args });
    const text = r?.content?.[0]?.text ?? "";
    let parsed: any = text;
    try {
        parsed = JSON.parse(text);
    } catch {
        /* text */
    }
    return { isError: Boolean(r?.isError), parsed, text };
};

const get = async (p: string) => {
    const res = await fetch(`${base}/v1${p}`, { headers: { "x-api-key": KEY } });
    return { status: res.status, body: await res.json() };
};
const put = async (p: string, body: unknown) => {
    const res = await fetch(`${base}/v1${p}`, { method: "PUT", headers: { "x-api-key": KEY, "content-type": "application/json" }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
};

beforeAll(async () => {
    const { getDb } = await import("../../lib/db");
    const db = getDb();
    const { data: conv } = await db.from("wa_conversations").insert({ chat_id: "15550001111@c.us", phone: "15550001111", name: "Asha Test", unread_count: 2, labels: ["vip"], last_message_at: new Date().toISOString() }).select("id").single();
    convId = conv!.id as string;
    await db.from("wa_conversations").insert({ chat_id: "15550002222@c.us", name: "Ben Archived", archived: true });
    const t0 = Date.now() - 60_000;
    for (let i = 0; i < 5; i++) {
        await db.from("wa_messages").insert({
            conversation_id: convId, chat_id: "15550001111@c.us", direction: i % 2 ? "out" : "in",
            body: i === 3 ? "the invoice is ready" : `hello ${i}`, starred: i === 1, created_at: new Date(t0 + i * 1000).toISOString(),
        });
    }
    await db.from("ai_interaction_log").insert({ feature: "ai_reply", contact_identifier: "15550001111@c.us", model: "m", status: "success", cost_usd: 0.01, input_tokens: 10, output_tokens: 5 });

    const { default: routes } = await import("../../server/routes");
    const { mountMcpServers } = await import("../../server/mcp");
    const app = express();
    app.use(express.json());
    app.use("/v1", routes);
    mountMcpServers(app, { getClient: () => null });
    await new Promise<void>((r) => { httpServer = app.listen(0, () => r()); });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
    wa = await connect("whatsapp");
    analytics = await connect("analytics");
}, 60_000);

afterAll(async () => {
    await wa?.close().catch(() => undefined);
    await analytics?.close().catch(() => undefined);
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

describe("inbox reads", () => {
    test("REST list, filters, one, messages, search", async () => {
        const all = await get("/inbox/conversations");
        expect(all.status).toBe(200);
        expect(all.body.total).toBe(2);
        const unread = await get("/inbox/conversations?unread=true");
        expect(unread.body.conversations.map((c: any) => c.name)).toEqual(["Asha Test"]);
        expect((await get("/inbox/conversations?archived=true")).body.conversations[0].name).toBe("Ben Archived");
        expect((await get("/inbox/conversations?label=vip")).body.total).toBe(1);
        expect((await get("/inbox/conversations?search=asha")).body.total).toBe(1);
        expect((await get("/inbox/conversations?unread=maybe")).status).toBe(400);

        expect((await get(`/inbox/conversations/${convId}`)).body.name).toBe("Asha Test");
        expect((await get(`/inbox/conversations/15550001111@c.us`)).body.id).toBe(convId);
        const missing = await get("/inbox/conversations/nope");
        expect(missing.status).toBe(404);
        expect(missing.body.error).toBe("not_found");

        const page1 = await get(`/inbox/conversations/${convId}/messages?limit=2`);
        expect(page1.body.messages.map((m: any) => m.body)).toEqual(["the invoice is ready", "hello 4"]);
        expect(page1.body.next_before).toBeTruthy();
        const page2 = await get(`/inbox/conversations/${convId}/messages?limit=2&before=${page1.body.next_before}`);
        expect(page2.body.messages.map((m: any) => m.body)).toEqual(["hello 1", "hello 2"]);
        const fwd = await get(`/inbox/conversations/${convId}/messages?limit=10&after=${page2.body.messages[1].id}`);
        expect(fwd.body.messages.map((m: any) => m.body)).toEqual(["the invoice is ready", "hello 4"]);

        const found = await get("/inbox/messages/search?q=invoice");
        expect(found.body.messages).toHaveLength(1);
        expect(found.body.messages[0].conversation.name).toBe("Asha Test");
        expect((await get("/inbox/messages/search?kind=starred")).body.messages[0].body).toBe("hello 1");
        expect((await get("/inbox/messages/search")).status).toBe(400);
    });

    test("MCP inbox tools", async () => {
        const list = await call(wa, "wa_list_conversations", { unread: true });
        expect(list.isError).toBe(false);
        expect(list.parsed.conversations[0].name).toBe("Asha Test");
        const msgs = await call(wa, "wa_list_conversation_messages", { conversation_id: "15550001111@c.us", limit: 3 });
        expect(msgs.parsed.messages).toHaveLength(3);
        const missing = await call(wa, "wa_get_conversation", { conversation_id: "nope" });
        expect(missing.isError).toBe(true);

        const started = await call(wa, "wa_start_conversation", { phone: "+1 555 000 3333", name: "Cara" });
        expect(started.isError).toBe(false);
        expect(started.parsed.chat_id).toBe("15550003333@c.us");
        const updated = await call(wa, "wa_update_conversation", { conversation_id: started.parsed.id, status: "closed", labels: ["a", "a", "b"] });
        expect(updated.parsed.status).toBe("closed");
        expect(updated.parsed.labels).toEqual(["a", "b"]);
        expect((await call(wa, "wa_update_conversation", { conversation_id: started.parsed.id })).isError).toBe(true);
        // no client: the import refuses instead of pretending
        expect((await call(wa, "wa_import_chats")).isError).toBe(true);
    });
});

describe("logs", () => {
    test("REST logs and limits", async () => {
        const ai = await get("/logs/ai");
        expect(ai.body.total).toBe(1);
        expect(ai.body.rows[0].final_prompt).toBeUndefined();
        expect((await get("/logs/ai?full=true")).body.rows[0]).toHaveProperty("final_prompt");
        const costs = await get("/logs/ai-costs");
        expect(costs.body.totals.all.calls).toBe(1);
        const limits = await get("/logs/send-limits");
        expect(limits.status).toBe(200);
        expect(limits.body.api).toHaveProperty("is_limit_exceeded");
        expect((await get("/logs/sending")).body.total).toBe(0);
        expect((await get("/logs/auto-replies?type=faq")).body.total).toBe(0);
        expect((await get("/logs/mcp?page_size=500")).status).toBe(400);
    });

    test("analytics tools and old names", async () => {
        const { tools } = await analytics.listTools();
        const names = tools.map((t) => t.name);
        expect(names).toContain("analytics_get_ai_costs");
        expect(names).not.toContain("analytics_whatsapp_limit");
        expect(names).not.toContain("analytics_automation_settings");
        expect((await call(analytics, "analytics_get_campaign_send_limit")).parsed).toHaveProperty("limit");
        expect((await call(analytics, "analytics_whatsapp_limit")).parsed).toHaveProperty("isLimitExceeded");
        const calls = await call(analytics, "analytics_list_mcp_calls", { server: "analytics" });
        expect(calls.isError).toBe(false);
        const status = await call(analytics, "analytics_get_ai_status");
        expect(status.parsed.configured).toBe(false);
    });
});

describe("settings", () => {
    test("REST settings never leak secrets", async () => {
        const sys = await get("/settings/system");
        expect(sys.body.company_name).toBeTruthy();
        expect(sys.body).not.toHaveProperty("webhook_url");
        expect(sys.body).not.toHaveProperty("webhook_password");
        const sending = await get("/settings/whatsapp");
        expect(JSON.stringify(sending.body)).not.toContain("phone_secret");
        expect(sending.body.api.cooldown_min_seconds).toBe(2);
        const saved = await put("/settings/whatsapp", { api: { cooldown_min_seconds: 3, cooldown_max_seconds: 9 } });
        expect(saved.body.api.cooldown_max_seconds).toBe(9);
        expect((await put("/settings/whatsapp", { campaign: { break_min_minutes: 50, break_max_minutes: 1 } })).status).toBe(400);
        expect((await put("/settings/log-groups", { api_logs: ["nope"] })).status).toBe(400);
        const groups = await put("/settings/log-groups", { api_logs: ["120363000000000001@g.us"] });
        expect(groups.body.api_logs).toEqual(["120363000000000001@g.us"]);
        expect((await get("/settings/ai")).body.configured).toBe(false);
    });

    test("MCP settings tools", async () => {
        const s = await call(wa, "wa_get_sending_settings");
        expect(s.parsed.api.cooldown_max_seconds).toBe(9);
        const g = await call(wa, "wa_set_log_groups", { campaign_logs: [] });
        expect(g.parsed.campaign_logs).toEqual([]);
        expect((await call(wa, "wa_get_log_groups")).parsed.api_logs).toEqual(["120363000000000001@g.us"]);
    });
});
