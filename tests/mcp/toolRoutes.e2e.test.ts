/** POST /v1/tools/:name runs any MCP tool over REST; GET /v1/tools lists them. */
import { test, expect, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Server } from "http";
import { makeFakeClient } from "./fakeClient";

if (!process.env.APP_SECRET) process.env.APP_SECRET = "test-app-secret";
const KEY = "tool-routes-test-key";
process.env.MCP_API_KEY = KEY;

let httpServer: Server;
let base = "";

beforeAll(async () => {
    const { default: toolRoutes, setToolRoutesWhatsApp } = await import("../../server/routes/src/toolRoutes");
    const fake = makeFakeClient();
    setToolRoutesWhatsApp(() => fake);
    const app = express();
    app.use(express.json());
    app.use("/v1/tools", toolRoutes);
    await new Promise<void>((resolve) => {
        httpServer = app.listen(0, () => resolve());
    });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}/v1/tools`;
});

afterAll(() => new Promise<void>((resolve) => httpServer.close(() => resolve())));

const call = (path: string, init: RequestInit = {}, key: string | null = KEY) =>
    fetch(`${base}${path}`, {
        ...init,
        headers: { "content-type": "application/json", ...(key ? { "x-api-key": key } : {}) },
    });

test("needs credentials", async () => {
    expect((await call("", {}, null)).status).toBe(401);
});

test("lists the catalogue with the scope each tool needs, without logging out", async () => {
    const res = await call("");
    expect(res.status).toBe(200);
    const { tools, total } = (await res.json()) as { tools: { name: string; level: string; scope: string }[]; total: number };
    expect(total).toBe(tools.length);
    expect(tools.length).toBeGreaterThan(150);
    expect(tools.find((t) => t.name === "wa_disconnect")).toBeUndefined();
    const del = tools.find((t) => t.level === "delete");
    expect(del?.scope).toBe("admin");
    expect(tools.find((t) => t.level === "create")?.scope).toBe("write");
    const groups = (await (await call("?group=groups")).json()) as { tools: { group: string }[] };
    expect(groups.tools.length).toBeGreaterThan(0);
    expect(groups.tools.every((t) => t.group === "groups")).toBe(true);
});

test("runs a read tool and returns its JSON", async () => {
    const res = await call("/wa_get_branding", { method: "POST", body: "{}" });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { data: unknown };
    expect(body.data).toBeTypeOf("object");
});

test("unknown tool is 404; logging out is not over REST", async () => {
    expect((await call("/wa_nope", { method: "POST", body: "{}" })).status).toBe(404);
    expect((await call("/wa_disconnect", { method: "POST", body: "{}" })).status).toBe(404);
});

test("bad arguments are a 400 with a message", async () => {
    const res = await call("/wa_get_chat_labels", { method: "POST", body: JSON.stringify({ chatId: 5 }) });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string; message: string };
    expect(body.error).toBe("tool_error");
    expect(body.message.length).toBeGreaterThan(0);
});
