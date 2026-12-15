/**
 * Automation cards, master switches, flows, the lists the automations fill and webhook contacts:
 * /v1 routes and the automation and crm MCP tools against a throwaway database. No WhatsApp client; nothing is sent.
 *
 * Run:  npx vitest run tests/mcp/automations.test.ts
 */
import { test, expect, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import express from "express";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { bearer, mintMcpToken } from "../oauthToken";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-auto-"));
process.env.DATA_DIR = tmp;
delete process.env.DATABASE_URL;
if (!process.env.APP_SECRET) process.env.APP_SECRET = "test-app-secret";
const KEY = "automation-test-key";
process.env.MCP_API_KEY = KEY;

let httpServer: Server;
let base = "";
let auto: McpClient;
let crm: McpClient;

const caller = (client: () => McpClient) => async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client().callTool({ name, arguments: args });
    const text = r?.content?.[0]?.text ?? "";
    let parsed: any = text;
    try {
        parsed = JSON.parse(text);
    } catch {
        /* text */
    }
    return { isError: Boolean(r?.isError), parsed, text };
};
const callAuto = caller(() => auto);
const callCrm = caller(() => crm);

const req = async (method: string, p: string, body?: unknown) => {
    const res = await fetch(`${base}/v1${p}`, {
        method,
        headers: { "x-api-key": KEY, ...(body ? { "content-type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, body: await res.json() };
};

beforeAll(async () => {
    const { default: routes } = await import("../../server/routes");
    const { mountMcpServers } = await import("../../server/mcp");
    const app = express();
    app.use(express.json());
    app.use("/v1", routes);
    mountMcpServers(app, { getClient: () => null });
    await new Promise<void>((r) => {
        httpServer = app.listen(0, () => r());
    });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
    const connect = async (p: string) => {
        const c = new McpClient({ name: `test${p}`, version: "1.0.0" });
        await c.connect(new StreamableHTTPClientTransport(new URL(`${base}${p}`), { requestInit: { headers: bearer(await mintMcpToken(p.split("/").pop()!)) } }));
        return c;
    };
    auto = await connect("/mcp/automation");
    crm = await connect("/mcp/crm");
});

afterAll(async () => {
    await auto?.close();
    await crm?.close();
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

test("cards: list all 21, get, save with dashboard checks, enable a never-saved card", async () => {
    const list = await req("GET", "/automations");
    expect(list.status).toBe(200);
    expect(list.body).toHaveLength(21);

    // specific routes win over /:key; unknown keys are 404
    expect((await req("GET", "/automations/settings")).status).toBe(200);
    expect((await req("GET", "/automations/nope")).status).toBe(404);
    expect((await req("GET", "/automations/prompt-based")).status).toBe(404);

    const faq = await req("GET", "/automations/faq");
    expect(faq.body.config.questions.length).toBeGreaterThan(0);

    // same validation as the editor
    const bad = await req("PUT", "/automations/business_hours", { config: { away_message: "" } });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe("invalid_input");

    const card = await req("GET", "/automations/business_hours");
    const saved = await req("PUT", "/automations/business_hours", { config: { ...card.body.config, away_message: "We are closed" } });
    expect(saved.status).toBe(200);
    expect(saved.body.enabled).toBe(false);

    // F3: switching a card that was never saved really writes a row
    const on = await req("POST", "/automations/group_welcome/enabled", { enabled: true });
    expect(on.status).toBe(200);
    const after = await req("GET", "/automations/group_welcome");
    expect(after.body.enabled).toBe(true);

    // conditions_based keeps its switch in automation_settings (F2)
    await req("POST", "/automations/conditions_based/enabled", { enabled: true });
    expect((await req("GET", "/automations/settings")).body.conditional_enabled).toBe(true);
});

test("master settings upsert and flows", async () => {
    const s = await callAuto("automation_update_settings", { ai_reply_delay_seconds: 12 });
    expect(s.isError).toBe(false);
    expect((await callAuto("automation_get_settings")).parsed.ai_reply_delay_seconds).toBe(12);

    const created = await req("POST", "/flows", { name: "Pricing", trigger_keywords: ["price"] });
    expect(created.status).toBe(201);
    const id = created.body.id;
    const edited = await callAuto("automation_save_flow", { id, is_active: false });
    expect(edited.parsed.is_active).toBe(false);
    // old name still works (F28)
    expect((await callAuto("automation_upsert_flow", { platform: "whatsapp", id, name: "Prices" })).parsed.name).toBe("Prices");

    expect((await callAuto("automation_delete_flow", { id })).isError).toBe(true); // no confirm
    expect((await callAuto("automation_delete_flow", { id, confirm: true })).isError).toBe(false);
    const missing = await callAuto("automation_delete_flow", { id, confirm: true });
    expect(missing.isError).toBe(true);
    expect(missing.text).toMatch(/No flow/);
});

test("removed and new automation tools are listed correctly", async () => {
    const { tools } = await auto.listTools();
    const names = tools.map((t) => t.name);
    expect(names).not.toContain("automation_get_prompt_config");
    expect(names).not.toContain("automation_update_prompt_config");
    expect(names).not.toContain("automation_upsert_flow");
    for (const n of ["automation_list", "automation_get_config", "automation_save_config", "automation_set_enabled", "automation_preview"]) expect(names).toContain(n);

    const cfg = await callAuto("automation_get_config", { key: "invite_tracker" });
    expect(cfg.parsed.key).toBe("invite_tracker");
    const preview = await callAuto("automation_preview", { key: "invite_tracker" });
    expect(preview.isError).toBe(false);
    const notReady = await callAuto("automation_send_scheduled_now", { item_id: "x" });
    expect(notReady.isError).toBe(true);
});

test("lists and webhook contacts", async () => {
    expect((await req("GET", "/leads")).body).toEqual([]);
    expect((await req("GET", "/leads?status=bogus")).status).toBe(400);
    expect((await req("PATCH", "/tickets/00000000-0000-0000-0000-000000000000", { status: "closed" })).status).toBe(404);
    expect((await callCrm("crm_list_conversation_tags", { intent: "sales" })).parsed).toEqual([]);

    const added = await req("POST", "/webhook-contacts", { username: "Ops", contact_number: "15550001111" });
    expect(added.status).toBe(201);
    expect((await req("POST", "/webhook-contacts", { username: "Dup", contact_number: "15550001111" })).status).toBe(409);
    const off = await callCrm("crm_update_webhook_contact", { id: added.body.id, is_active: false });
    expect(off.parsed.is_active).toBe(false);
    expect((await callCrm("crm_delete_webhook_contact", { id: added.body.id, confirm: true })).isError).toBe(false);
    expect((await req("DELETE", `/webhook-contacts/${added.body.id}`)).status).toBe(404);
});
