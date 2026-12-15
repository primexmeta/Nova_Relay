/**
 * Owner-set daily limits on MCP and the 2-minute repeat guard, over HTTP with real OAuth tokens.
 * Uses template tools only (no WhatsApp; nothing is sent). Throwaway DATA_DIR (tests/setup-data-dir.ts).
 *
 * Run:  npx vitest run tests/mcp/limits.test.ts
 */
import { test, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { bearer, mintMcpToken } from "../oauthToken";

let httpServer: Server;
let base = "";
let appA: McpClient;
let appB: McpClient;
let limits: typeof import("../../server/mcp/src/limits");

const connect = async (name: string) => {
    const c = new McpClient({ name, version: "1.0.0" });
    await c.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp`), { requestInit: { headers: bearer(await mintMcpToken(undefined, name)) } }));
    return c;
};

const call = async (client: McpClient, name: string, args: Record<string, unknown> = {}) => {
    const r: any = await client.callTool({ name, arguments: args });
    const text: string = r?.content?.[0]?.text ?? "";
    let parsed: any = text;
    try {
        parsed = JSON.parse(text);
    } catch {
        /* text */
    }
    return { isError: Boolean(r?.isError), text, parsed };
};

const setLimits = async (l: { changes: number; perApp: number; deletes: number }) => {
    const saved = await limits.saveMcpLimits(l);
    if ("error" in saved) throw new Error(saved.error);
};

const clearUsage = async () => {
    const { getDb } = await import("../../lib/db");
    await getDb().from("mcp_usage").delete().neq("day", "");
    await getDb().from("mcp_repeat_guard").delete().neq("fingerprint", "");
};

beforeAll(async () => {
    limits = await import("../../server/mcp/src/limits");
    const { mountMcpServer } = await import("../../server/mcp");
    const app = express();
    app.use(express.json());
    mountMcpServer(app, { getClient: () => null });
    await new Promise<void>((r) => {
        httpServer = app.listen(0, () => r());
    });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
    appA = await connect("Limits app A");
    appB = await connect("Limits app B");
});

afterAll(async () => {
    await appA?.close();
    await appB?.close();
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

test("defaults are 500 / 200 / 20 and bad values are refused", async () => {
    expect(await limits.getMcpLimits()).toEqual({ changes: 500, perApp: 200, deletes: 20 });
    for (const bad of [{ changes: -1, perApp: 1, deletes: 1 }, { changes: 1.5, perApp: 1, deletes: 1 }, { changes: 100_001, perApp: 1, deletes: 1 }, { changes: 1 }]) {
        expect(await limits.saveMcpLimits(bad)).toEqual({ error: "Each limit must be a whole number from 0 to 100,000." });
    }
});

test("per app, all apps and delete limits; reads are never limited", async () => {
    await clearUsage();
    await setLimits({ changes: 3, perApp: 2, deletes: 1 });

    const t1 = await call(appA, "crm_create_template", { name: "Limit one", message_body: "Hi" });
    expect(t1.isError).toBe(false);
    expect((await call(appA, "crm_update_template", { template_id: t1.parsed.id, message_body: "Hello" })).isError).toBe(false);

    const third = await call(appA, "crm_update_template", { template_id: t1.parsed.id, message_body: "Hey" });
    expect(third.isError).toBe(true);
    expect(third.text).toContain("This app has made its 2 changes for today");
    expect(third.text).toContain("midnight UTC");

    // reads still go through
    expect((await call(appA, "crm_list_templates")).isError).toBe(false);

    // app B: one delete fits (all apps 3 of 3), then the all-apps limit stops it
    expect((await call(appB, "crm_delete_template", { template_id: t1.parsed.id })).isError).toBe(false);
    const overAll = await call(appB, "crm_create_template", { name: "Limit two", message_body: "Hi" });
    expect(overAll.isError).toBe(true);
    expect(overAll.text).toContain("The limit of 3 changes a day through AI apps has been reached");

    // the delete limit (1) is used up, even with room for changes
    await setLimits({ changes: 100, perApp: 100, deletes: 1 });
    const t2 = await call(appB, "crm_create_template", { name: "Limit three", message_body: "Hi" });
    expect(t2.isError).toBe(false);
    const overDeletes = await call(appB, "crm_delete_template", { template_id: t2.parsed.id });
    expect(overDeletes.isError).toBe(true);
    expect(overDeletes.text).toContain("The limit of 1 delete a day");

    // usage matches what went through
    const usage = await limits.getMcpUsageToday();
    expect(usage.changes).toBe(4);
    expect(usage.deletes).toBe(1);
    expect(Object.values(usage.perApp).sort()).toEqual([2, 2]);
    expect(new Date(usage.resetsAt).getUTCHours()).toBe(0);

    const { listConnections } = await import("../../server/oauth/src/connections");
    const listed = await listConnections();
    if (!("data" in listed)) throw new Error(listed.error);
    for (const c of listed.data) if (usage.perApp[c.grant_id] !== undefined) expect(c.changes_today).toBe(usage.perApp[c.grant_id]);

    // refusals are logged, never the text
    const { getDb } = await import("../../lib/db");
    const logged = await getDb().from("mcp_tool_log").select("status, error_message, server").eq("tool", "crm_delete_template").eq("status", "error");
    expect((logged.data ?? []).some((r: any) => String(r.error_message).includes("delete a day") && r.server === "mcp")).toBe(true);
});

test("a limit of 0 stops that kind", async () => {
    await clearUsage();
    await setLimits({ changes: 0, perApp: 100, deletes: 100 });
    const r = await call(appA, "crm_create_template", { name: "Zero", message_body: "Hi" });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("The limit of 0 changes a day");
    expect((await call(appA, "crm_list_templates")).isError).toBe(false);
});

test("the same create within 2 minutes is refused; a failed create releases its mark", async () => {
    await clearUsage();
    await setLimits({ changes: 100, perApp: 100, deletes: 100 });
    const first = await call(appA, "crm_create_template", { name: "Repeat me", message_body: "Hi" });
    expect(first.isError).toBe(false);
    const again = await call(appA, "crm_create_template", { message_body: "Hi", name: "Repeat me" });
    expect(again.isError).toBe(true);
    expect(again.text).toBe(limits.REPEAT_MESSAGE);
    // another app sending the same is a repeat too (one owner, one workspace)
    expect((await call(appB, "crm_create_template", { name: "Repeat me", message_body: "Hi" })).text).toBe(limits.REPEAT_MESSAGE);
    // different details go through
    expect((await call(appA, "crm_create_template", { name: "Repeat me", message_body: "Hi again" })).isError).toBe(false);

    // a create that fails does not count as done: the same call again is tried, not called a repeat
    const bad = { url: "http://127.0.0.1:1/missing.png" };
    const f1 = await call(appA, "crm_upload_media", bad);
    expect(f1.isError).toBe(true);
    const f2 = await call(appA, "crm_upload_media", bad);
    expect(f2.isError).toBe(true);
    expect(f2.text).not.toBe(limits.REPEAT_MESSAGE);

    // an edit repeated is fine
    const t = first.parsed.id;
    expect((await call(appA, "crm_update_template", { template_id: t, message_body: "X" })).isError).toBe(false);
    expect((await call(appA, "crm_update_template", { template_id: t, message_body: "X" })).isError).toBe(false);
});

test("stdio and in-process calls (no OAuth caller) are not limited or counted", async () => {
    await clearUsage();
    await setLimits({ changes: 0, perApp: 0, deletes: 0 });
    const { buildMcpServer } = await import("../../server/mcp");
    const server = buildMcpServer({ getClient: () => null, serverKey: "stdio" });
    const [a, b] = InMemoryTransport.createLinkedPair();
    const local = new McpClient({ name: "local", version: "1.0.0" });
    await Promise.all([server.connect(a), local.connect(b)]);
    const made = await call(local, "crm_create_template", { name: "Local", message_body: "Hi" });
    expect(made.isError).toBe(false);
    expect((await call(local, "crm_create_template", { name: "Local", message_body: "Hi" })).text).not.toBe(limits.REPEAT_MESSAGE);
    expect((await call(local, "crm_delete_template", { template_id: made.parsed.id })).isError).toBe(false);
    const usage = await limits.getMcpUsageToday();
    expect(usage.changes).toBe(0);
    await local.close();
    await server.close();
    await setLimits({ changes: 500, perApp: 200, deletes: 20 });
});

test("helpers: stable fingerprints and plain messages", () => {
    expect(limits.fingerprint("t", { a: 1, b: [1, { y: 2, x: 1 }] })).toBe(limits.fingerprint("t", { b: [1, { x: 1, y: 2 }], a: 1 }));
    expect(limits.fingerprint("t", { a: 1 })).not.toBe(limits.fingerprint("u", { a: 1 }));
    const at = new Date(Date.UTC(2026, 0, 1, 18, 48));
    expect(limits.limitMessage("all", { changes: 500, perApp: 200, deletes: 20 }, at)).toBe(
        "The limit of 500 changes a day through AI apps has been reached. It starts again at midnight UTC (in 5 h 12 min). The owner can change it on the MCP page."
    );
});
