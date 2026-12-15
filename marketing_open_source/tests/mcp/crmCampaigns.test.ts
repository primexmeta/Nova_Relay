/**
 * Audiences, contacts, opt-outs, templates, media and campaigns: /v1 routes and crm MCP tools against a throwaway
 * database. No WhatsApp client and nothing is sent (campaigns are only scheduled, never set active).
 *
 * Run:  npx vitest run tests/mcp/crmCampaigns.test.ts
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

// a scratch database, set before any backend module loads
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mkt-crm-"));
process.env.DATA_DIR = tmp;
delete process.env.DATABASE_URL;
if (!process.env.APP_SECRET) process.env.APP_SECRET = "test-app-secret";
const KEY = "crm-test-key";
process.env.MCP_API_KEY = KEY;

let httpServer: Server;
let base = "";
let crm: McpClient;

const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r: any = await crm.callTool({ name, arguments: args });
    const text = r?.content?.[0]?.text ?? "";
    let parsed: any = text;
    try {
        parsed = JSON.parse(text);
    } catch {
        /* text */
    }
    return { isError: Boolean(r?.isError), parsed, text };
};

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
    crm = new McpClient({ name: "crm-test", version: "1.0.0" });
    await crm.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/crm`), { requestInit: { headers: bearer(await mintMcpToken("crm")) } }));
});

afterAll(async () => {
    await crm?.close();
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

test("audience, contacts and opt-outs over REST", async () => {
    const created = await req("POST", "/audience", { name: "Leads" });
    expect(created.status).toBe(201);
    const id = created.body.id;

    // F1: upload writes audience contacts; a repeat in the same audience is reported per row
    const up = await req("POST", "/audience/upload-contacts", { audiences: { id }, contacts: [{ phone_number: "+15550000001" }, { phone_number: "+15550000002" }] });
    expect(up.body.uploaded).toBe(2);
    const again = await req("POST", "/audience/upload-contacts", { audiences: { id }, contacts: [{ phone_number: "+15550000001" }] });
    expect(again.body.errors[0].error).toBe("Already in this audience");

    // F8: counts and is_group
    const list = await req("GET", "/audience");
    expect(list.body.audiences.find((a: any) => a.id === id)).toMatchObject({ contact_count: 2, is_group: false });

    const one = await req("GET", `/audience/${id}?limit=1`);
    expect(one.body.contacts).toHaveLength(1);
    expect(one.body.total).toBe(2);

    // F5: any number format matches
    const marked = await req("POST", "/opt-outs", { contact: "+1 555 000 0002" });
    expect(marked.body.contact).toBe("15550000002@c.us");
    const checked = await req("GET", "/opt-outs/check?contact=15550000002@c.us");
    expect(checked.body.opted_out).toBe(true);

    expect((await req("GET", "/audience/nope")).status).toBe(404);
    expect((await req("POST", "/audience", {})).body.error).toBe("invalid_input");
});

test("templates and campaigns skip opted-out numbers; deletes need confirm on MCP", async () => {
    const audiences = await call("crm_list_audiences");
    const audienceId = audiences.parsed.find((a: any) => a.name === "Leads").id;

    const tpl = await call("crm_create_template", { name: "Hello", message_body: "Hi {{name}}" });
    expect(tpl.isError).toBe(false);

    const pre = await call("crm_check_campaign_audience", { audience_id: audienceId, template_id: tpl.parsed.id });
    expect(pre.parsed).toMatchObject({ total: 1, opted_out: 1, new: 1 });

    const sched = await call("crm_schedule_campaign", { audience_id: audienceId, template_id: tpl.parsed.id, mode: "all" });
    expect(sched.parsed).toMatchObject({ scheduled: 1, skipped: 1, status: "scheduled" });

    const detail = await req("GET", `/campaigns/${sched.parsed.campaign_id}`);
    expect(detail.body.stats.pending).toBe(1);

    const paused = await req("POST", `/campaigns/${sched.parsed.campaign_id}/status`, { status: "paused" });
    expect(paused.body.status).toBe("paused");
    expect((await req("POST", "/campaigns/nope/status", { status: "paused" })).status).toBe(404);

    const refused = await call("crm_delete_campaign", { campaign_id: sched.parsed.campaign_id });
    expect(refused.isError).toBe(true);
    const deleted = await call("crm_delete_campaign", { campaign_id: sched.parsed.campaign_id, confirm: true });
    expect(deleted.isError).toBe(false);

    const old = await call("crm_list_whatsapp_audiences");
    expect(old.isError).toBe(false);

    const names = (await crm.listTools()).tools.map((t) => t.name);
    expect(names).toEqual(expect.arrayContaining(["crm_list_audiences", "crm_schedule_campaign", "crm_upload_media", "crm_list_contacts"]));
    expect(names).not.toContain("crm_list_whatsapp_audiences");

    const media = await req("POST", "/media", { url: "http://127.0.0.1/x.png" });
    expect(media.body.error).toBe("invalid_input");
});

test("a misspelt tool field is refused instead of silently dropped", async () => {
    const r = await call("crm_create_template", { name: "Typo", content: "Hi" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/content|unrecognized|message_body/i);
    const list = await call("crm_list_templates");
    expect(JSON.stringify(list.parsed)).not.toContain("Typo");
});
