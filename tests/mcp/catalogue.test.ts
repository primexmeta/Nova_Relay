/**
 * lib/mcp/catalogue.ts is the one list of MCP tools (name, title, group, level, summary). This fails when it and the
 * tools the server registers differ, so the MCP page and the Allow page can never offer a tool that is not there.
 * In-process, no auth (every listed tool), no WhatsApp.
 */
import { test, expect, beforeAll, afterAll } from "vitest";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { CATALOGUE, GROUPS, LEVELS, TOOL_ALIASES, TOOL_NAMES, normalizeTools, readTools, summariseTools, toolInfo } from "../../lib/mcp/catalogue";

let server: McpServer;
let client: McpClient;
let listed: { name: string; title?: string; annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean } }[] = [];
let registered: string[] = [];

beforeAll(async () => {
    const { buildMcpServer } = await import("../../server/mcp");
    server = buildMcpServer({ getClient: () => null });
    registered = Object.keys((server as unknown as { _registeredTools: Record<string, unknown> })._registeredTools);
    const [a, b] = InMemoryTransport.createLinkedPair();
    client = new McpClient({ name: "catalogue-test", version: "1.0.0" });
    await Promise.all([server.connect(a), client.connect(b)]);
    listed = (await client.listTools()).tools;
});

afterAll(async () => {
    await client?.close();
    await server?.close();
});

test("tools/list is exactly the catalogue (174 tools)", () => {
    const names = listed.map((t) => t.name);
    expect(names.length).toBe(174);
    expect(TOOL_NAMES.length).toBe(174);
    expect(new Set(names)).toEqual(new Set(TOOL_NAMES));
});

test("the hidden registered tools are exactly the aliases, and every alias points into the catalogue", () => {
    const hidden = registered.filter((n) => !TOOL_NAMES.includes(n));
    expect(new Set(hidden)).toEqual(new Set(Object.keys(TOOL_ALIASES)));
    expect(registered.length).toBe(183);
    for (const target of Object.values(TOOL_ALIASES)) expect(TOOL_NAMES).toContain(target);
});

test("every entry has a known group and level, a title and a one-line summary; names are unique", () => {
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length);
    for (const t of CATALOGUE) {
        expect(GROUPS).toContain(t.group);
        expect(LEVELS).toContain(t.level);
        expect(t.title.trim()).not.toBe("");
        expect(t.summary.trim()).not.toBe("");
        expect(t.summary.length).toBeLessThanOrEqual(200);
        expect(t.summary).not.toMatch(/\n/);
    }
    const counts = Object.fromEntries(LEVELS.map((l) => [l, CATALOGUE.filter((t) => t.level === l).length]));
    expect(counts).toEqual({ read: 79, create: 27, edit: 55, delete: 13 });
});

test("annotations follow the level", () => {
    for (const t of listed) {
        const level = toolInfo(t.name)!.level;
        expect({ name: t.name, readOnly: t.annotations?.readOnlyHint }).toEqual({ name: t.name, readOnly: level === "read" });
        expect({ name: t.name, destructive: t.annotations?.destructiveHint }).toEqual({ name: t.name, destructive: level === "edit" || level === "delete" });
    }
});

test("helpers", () => {
    expect(normalizeTools(["wa_send_text", "nope", "wa_list_chats", "wa_send_text", "wa_list_inbox_messages", 3])).toEqual(["wa_list_chats", "wa_send_text"]);
    expect(normalizeTools("wa_send_text")).toEqual([]);
    expect(toolInfo("automation_upsert_flow")?.name).toBe("automation_save_flow");
    expect(readTools().length).toBe(79);
    expect(summariseTools([])).toBe("No tools");
    expect(summariseTools(["wa_list_chats", "wa_send_text"])).toBe("2 of 174 tools · read, create");
});
