/**
 * Every /v1 error is { error: "<code>", message: "<plain sentence>" }, with no stack, details or database text.
 * Throwaway DATA_DIR (tests/setup-data-dir.ts). WhatsApp is a fake client that only answers getChatById; nothing is sent.
 */
import { test, expect, describe, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "http";

const KEY = "errors-test-key";
process.env.MCP_API_KEY = KEY;

// a "ready" WhatsApp that knows no chats
const wa = vi.hoisted(() => ({ ready: false }));
vi.mock("../../server/config/src/whatsapp", async (importOriginal) => {
    const real = await importOriginal<typeof import("../../server/config/src/whatsapp")>();
    const fake = {
        getChatById: async (id: string) => {
            if (id === "120363000000000001@g.us") return undefined;
            throw new Error("Evaluation failed: Error: wid error: invalid wid");
        },
    };
    return { ...real, getIsClientReady: () => wa.ready, getWhatsAppClient: () => (wa.ready ? (fake as never) : null) };
});

let httpServer: Server;
let base = "";

const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${base}${path}`, {
        method,
        headers: { "x-api-key": KEY, "Content-Type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
};

/** The one error shape: exactly error + message, both strings. */
const expectError = (r: { status: number; body: Record<string, unknown> }, status: number, code: string) => {
    expect(r.status).toBe(status);
    expect(Object.keys(r.body).sort()).toEqual(["error", "message"]);
    expect(r.body.error).toBe(code);
    expect(typeof r.body.message).toBe("string");
    expect(String(r.body.message)).not.toMatch(/UNIQUE|constraint|SQLITE|Evaluation failed|wid error|\bat .+\(.+:\d+:\d+\)/);
};

beforeAll(async () => {
    const app = (await import("../../server/app")).default;
    await new Promise<void>((r) => { httpServer = app.listen(0, () => r()); });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
});

afterAll(async () => {
    await new Promise<void>((r) => httpServer?.close(() => r()));
});

describe("older routes use the shared error shape", () => {
    test("POST /v1/message", async () => {
        expectError(await call("POST", "/v1/message", {}), 400, "invalid_input");
        expectError(await call("POST", "/v1/message", { phone_number: "+15550001111" }), 400, "invalid_input");
    });

    test("POST /v1/validate-number", async () => {
        expectError(await call("POST", "/v1/validate-number", {}), 400, "invalid_input");
        wa.ready = false;
        expectError(await call("POST", "/v1/validate-number", { phone_number: "+15550001111" }), 503, "not_ready");
    });

    test("GET /v1/groups while WhatsApp is down", async () => {
        wa.ready = false;
        expectError(await call("GET", "/v1/groups"), 503, "not_ready");
    });

    test("POST /v1/auth keeps its codes", async () => {
        const res = await fetch(`${base}/v1/auth`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
        expectError({ status: res.status, body: await res.json() }, 400, "missing_fields");
    });

    test("POST /v1/inbox actions", async () => {
        expectError(await call("POST", "/v1/inbox/send", {}), 400, "invalid_input");
        expectError(await call("POST", "/v1/inbox/send", { conversation_id: "nope", text: "hi" }), 404, "not_found");
        expectError(await call("POST", "/v1/inbox/read", { conversation_id: "nope" }), 404, "not_found");
        expectError(await call("POST", "/v1/inbox/react", { message_id: "nope" }), 400, "invalid_input");
        expectError(await call("POST", "/v1/inbox/chat", { conversation_id: "nope", action: "pin" }), 404, "not_found");
        expectError(await call("POST", "/v1/inbox/person", { id: "bad" }), 400, "invalid_input");
    });
});

describe("POST /v1/groups/send", () => {
    test("a malformed or one-to-one id is 400", async () => {
        expectError(await call("POST", "/v1/groups/send", { message: "hi" }), 400, "invalid_input");
        expectError(await call("POST", "/v1/groups/send", { group_id: "not-a-group", message: "hi" }), 400, "invalid_input");
        expectError(await call("POST", "/v1/groups/send", { group_id: "15550001111@c.us", message: "hi" }), 400, "invalid_input");
    });

    test("an unknown group is 404, not 500", async () => {
        wa.ready = true;
        try {
            expectError(await call("POST", "/v1/groups/send", { group_id: "120363000000000000@g.us", message: "hi" }), 404, "not_found");
            expectError(await call("POST", "/v1/groups/send", { group_id: "120363000000000001@g.us", message: "hi" }), 404, "not_found");
        } finally {
            wa.ready = false;
        }
    });
});

describe("duplicate numbers are a plain 409", () => {
    test("PATCH /v1/contacts/:id", async () => {
        const audience = await call("POST", "/v1/audience", { name: "Dup test" });
        expect(audience.status).toBe(201);
        const aid = String(audience.body.id);
        const a = await call("POST", "/v1/contacts", { audience_id: aid, phone_number: "+15550002001" });
        const b = await call("POST", "/v1/contacts", { audience_id: aid, phone_number: "+15550002002" });
        expect([a.status, b.status]).toEqual([201, 201]);
        const r = await call("PATCH", `/v1/contacts/${b.body.id}`, { phone_number: "+15550002001" });
        expectError(r, 409, "conflict");
        expect(r.body.message).toBe("Another contact in this audience already has this phone number.");
    });

    test("PATCH /v1/audience/:id/contacts/:contactId", async () => {
        const audience = await call("POST", "/v1/audience", { name: "Dup test 2" });
        const aid = String(audience.body.id);
        const up = await call("POST", "/v1/audience/upload-contacts", { audiences: { id: aid }, contacts: [{ phone_number: "+15550003001" }, { phone_number: "+15550003002" }] });
        expect(up.status).toBe(200);
        const rows = up.body.contacts as { id: string; phone_number: string }[];
        const second = rows.find((c) => c.phone_number === "+15550003002")!;
        const r = await call("PATCH", `/v1/audience/${aid}/contacts/${second.id}`, { phone_number: "+15550003001" });
        expectError(r, 409, "conflict");
        expect(r.body.message).toBe("Another contact in this audience already has this phone number.");
    });
});

describe("GET /v1/outbox", () => {
    test("lists only queued outgoing messages", async () => {
        const { getDb } = await import("../../lib/db");
        const db = getDb();
        await db.from("whatsapp_inbox_messages").insert({ to_number: "+15550004001", message_body: "queued", status: "pending", raw_data: { phone_number: "+15550004001" } });
        await db.from("whatsapp_inbox_messages").insert({ to_number: "15550004002@c.us", message_body: "hello there", status: "received", raw_data: { id: "false_15550004002@c.us_A1" } });
        // chat history synced for the AI, as upsertWhatsAppChatMessage stores it
        await db.from("whatsapp_inbox_messages").insert({ to_number: "15550004003@c.us", message_body: "old reply", status: "sent", raw_data: { id: "true_15550004003@c.us_B2", from_me: true } });
        const r = await call("GET", "/v1/outbox");
        expect(r.status).toBe(200);
        const bodies = (r.body.messages as { message_body: string }[]).map((m) => m.message_body);
        expect(bodies).toContain("queued");
        expect(bodies).not.toContain("hello there");
        expect(bodies).not.toContain("old reply");
        expect((await call("GET", "/v1/outbox?status=received")).body.count).toBe(0);
    });
});

describe("internal errors", () => {
    test("sendResult never passes database text through", async () => {
        const { sendResult, errResult, INTERNAL_MESSAGE } = await import("../../server/config/src/apiResult");
        let status = 0;
        let sent: unknown;
        const res = { req: { method: "GET", originalUrl: "/v1/x" }, status(s: number) { status = s; return this; }, json(b: unknown) { sent = b; return this; } };
        sendResult(res as never, errResult("internal", "SQLITE_ERROR: no such table: whatsapp_contacts"));
        expect(status).toBe(500);
        expect(sent).toEqual({ error: "internal", message: INTERNAL_MESSAGE });
    });
});
