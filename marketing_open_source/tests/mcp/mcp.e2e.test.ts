/**
 * End-to-end test for the WhatsApp MCP server.
 *
 * Boots a real Express app, mounts the MCP suite at /mcp/<name> over the real
 * Streamable-HTTP transport, then drives it with a real MCP SDK client over
 * HTTP — initialize handshake, tools/list and tools/call — asserting on the
 * structured results. The live WhatsApp client is replaced with an in-memory
 * fake (tests/mcp/fakeClient.ts) so no browser/phone/session is needed.
 *
 * Run:  npx vitest run tests/mcp
 */
import { test, expect, describe, beforeAll, afterAll } from "vitest";
import express from "express";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { makeFakeClient } from "./fakeClient";
import { mintMcpTokens } from "../oauthToken";

// Ensure the env vars that server/config/src/env.ts requires exist BEFORE importing
// any backend module (mountMcpServers → auth → jwt → env). Real values from .env
// are kept if already present; otherwise these dummies let the module load.
const ENV_DEFAULTS: Record<string, string> = {
    APP_SECRET: "test-app-secret",
};
for (const [k, v] of Object.entries(ENV_DEFAULTS)) {
    if (!process.env[k]) process.env[k] = v;
}
const MCP_API_KEY = "e2e-test-mcp-key";
process.env.MCP_API_KEY = MCP_API_KEY;
// MCP is OAuth only: tokens are minted through server/oauth (tests/oauthToken.ts)
const tokens: Record<string, string> = {};
const authFor = (serverPath: string) => ({ authorization: `Bearer ${tokens[serverPath.split("/").pop()!]}` });

let httpServer: Server;
let basePort: number;
let mcp: McpClient;

const makeCaller = (client: McpClient) => async (name: string, args: Record<string, unknown> = {}) => {
    const result: any = await client.callTool({ name, arguments: args });
    const text = result?.content?.[0]?.text ?? "";
    let parsed: any = text;
    try {
        parsed = JSON.parse(text);
    } catch {
        /* leave as text */
    }
    return { isError: Boolean(result?.isError), text, parsed };
};

/** Connect a fresh MCP client to one of the suite's servers on the shared app. */
const connectTo = async (serverPath: string): Promise<McpClient> => {
    const client = new McpClient({ name: `e2e${serverPath.replace(/\//g, "-")}`, version: "1.0.0" });
    await client.connect(
        new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${basePort}${serverPath}`), {
            requestInit: { headers: authFor(serverPath) },
        })
    );
    return client;
};

const callJson = (name: string, args: Record<string, unknown> = {}) => makeCaller(mcp)(name, args);

beforeAll(async () => {
    // Dynamic import so the env defaults above are in place first.
    const { mountMcpServers } = await import("../../server/mcp");
    Object.assign(tokens, await mintMcpTokens(["whatsapp", "analytics", "crm", "automation", "all"]));

    const app = express();
    app.use(express.json());
    mountMcpServers(app, { getClient: () => makeFakeClient() });

    await new Promise<void>((resolve) => {
        httpServer = app.listen(0, () => resolve());
    });
    basePort = (httpServer.address() as { port: number }).port;
    const url = new URL(`http://127.0.0.1:${basePort}/mcp/whatsapp`);

    mcp = new McpClient({ name: "mcp-e2e-test", version: "1.0.0" });
    await mcp.connect(
        new StreamableHTTPClientTransport(url, {
            requestInit: { headers: authFor("/mcp/whatsapp") },
        })
    );
});

afterAll(async () => {
    await mcp?.close();
    await new Promise<void>((resolve) => httpServer?.close(() => resolve()));
});

describe("WhatsApp MCP server (e2e over HTTP)", () => {
    test("lists a broad set of grouped tools", async () => {
        const { tools } = await mcp.listTools();
        const names = tools.map((t) => t.name);

        expect(tools.length).toBeGreaterThan(40);
        // one representative tool per domain
        for (const expected of [
            "wa_list_contacts",
            "wa_archive_chat",
            "wa_react_to_message",
            "wa_create_group",
            "wa_send_poll",
            "wa_list_labels",
            "wa_set_status",
            "wa_get_connection_info",
            // Phase-1 messaging / campaign / inbox tools
            "wa_send_text",
            "wa_send_media",
            "wa_send_to_group",
            "wa_list_outbox",
            "wa_get_conversation_summary",
        ]) {
            expect(names).toContain(expected);
        }
        // old names stay callable for one release but are not listed (F28); T37 is gone
        for (const hidden of ["wa_list_inbox_messages", "wa_set_campaign_status", "wa_get_conversation_history"]) {
            expect(names).not.toContain(hidden);
        }
    });

    test("old tool names still work as hidden aliases", async () => {
        const res = await callJson("wa_list_inbox_messages", { limit: 1 });
        expect(res.isError).toBe(false);
        expect(Array.isArray(res.parsed)).toBe(true);
    });

    test("destructive tools need confirm: true", async () => {
        const refused = await callJson("wa_leave_group", { groupId: "120363000000000000@g.us" });
        expect(refused.isError).toBe(true);
        expect(refused.text).toContain("confirm: true");
        const left = await callJson("wa_leave_group", { groupId: "120363000000000000@g.us", confirm: true });
        expect(left.isError).toBe(false);

        const everyone = await callJson("wa_delete_message", { messageId: "abc@c.us", everyone: true });
        expect(everyone.isError).toBe(true);

        const noTarget = await callJson("wa_approve_membership_requests", { groupId: "120363000000000000@g.us" });
        expect(noTarget.isError).toBe(true);
    });

    test("phase-1: send to group routes through the client", async () => {
        const res = await callJson("wa_send_to_group", {
            groupId: "120363000000000000@g.us",
            message: "hello team",
        });
        expect(res.isError).toBe(false);
        expect(res.parsed.sent).toBe(true);
        expect(res.parsed.groupName).toBe("Test Group");
    });

    test("session / health tools", async () => {
        const state = await callJson("wa_get_state");
        expect(state.isError).toBe(false);
        expect(state.parsed.state).toBe("CONNECTED");

        const info = await callJson("wa_get_connection_info");
        expect(info.parsed.connected).toBe(true);
        expect(info.parsed.me.number).toBe("+918888888888");

        const version = await callJson("wa_get_wweb_version");
        expect(version.parsed.wwebVersion).toBe("2.3000.0");
    });

    test("contact tools", async () => {
        const contacts = await callJson("wa_list_contacts", { limit: 5 });
        expect(contacts.isError).toBe(false);
        expect(Array.isArray(contacts.parsed)).toBe(true);
        expect(contacts.parsed[0].name).toBe("Alice");

        const reg = await callJson("wa_is_registered_user", { contactId: "919999999999@c.us" });
        expect(reg.parsed.isRegistered).toBe(true);

        const pic = await callJson("wa_get_profile_pic", { contactId: "919999999999@c.us" });
        expect(pic.parsed.profilePicUrl).toContain("https://example.test/pic/");
    });

    test("chat tools", async () => {
        const chats = await callJson("wa_list_chats");
        expect(chats.parsed.length).toBe(2);

        const archived = await callJson("wa_archive_chat", { chatId: "919999999999@c.us" });
        expect(archived.parsed.archived).toBe(true);

        const seen = await callJson("wa_mark_chat_seen", { chatId: "919999999999@c.us" });
        expect(seen.parsed.seen).toBe(true);

        const msgs = await callJson("wa_fetch_messages", { chatId: "919999999999@c.us", limit: 2 });
        expect(msgs.parsed.length).toBe(2);
    });

    test("message tools", async () => {
        const react = await callJson("wa_react_to_message", { messageId: "abc@c.us", reaction: "👍" });
        expect(react.parsed.reacted).toBe(true);

        const reply = await callJson("wa_reply_to_message", { messageId: "abc@c.us", content: "thanks!" });
        expect(reply.parsed.body).toBe("thanks!");
    });

    test("group admin tools", async () => {
        const group = await callJson("wa_get_group", { groupId: "120363000000000000@g.us" });
        expect(group.parsed.isGroup).toBe(true);
        expect(group.parsed.participants.length).toBe(2);

        const created = await callJson("wa_create_group", {
            title: "New Launch Group",
            participantIds: ["919999999999@c.us"],
        });
        expect(created.isError).toBe(false);

        const added = await callJson("wa_add_participants", {
            groupId: "120363000000000000@g.us",
            participantIds: ["917777777777@c.us"],
        });
        expect(added.isError).toBe(false);

        const invite = await callJson("wa_get_group_invite_code", { groupId: "120363000000000000@g.us" });
        expect(invite.parsed.inviteLink).toBe("https://chat.whatsapp.com/ABCDEF123456");
    });

    test("rich content + labels + presence", async () => {
        const poll = await callJson("wa_send_poll", {
            chatId: "919999999999@c.us",
            question: "Best time for a call?",
            options: ["Morning", "Evening"],
        });
        expect(poll.isError).toBe(false);

        const loc = await callJson("wa_send_location", {
            chatId: "919999999999@c.us",
            latitude: 28.6,
            longitude: 77.2,
            name: "Office",
        });
        expect(loc.isError).toBe(false);

        const labels = await callJson("wa_list_labels");
        expect(labels.parsed[0].name).toBe("Lead");

        const status = await callJson("wa_set_status", { status: "Out of office" });
        expect(status.parsed.updated).toBe(true);
    });

    test("validation error for bad input", async () => {
        // contactId is required → expect an error result
        const res = await callJson("wa_get_contact", {});
        expect(res.isError).toBe(true);
    });
});

describe("Analytics / CRM / Automation MCP servers (e2e over HTTP)", () => {
    test("the suite exposes one server per channel via discovery", async () => {
        const res = await fetch(`http://127.0.0.1:${basePort}/mcp`);
        const body: any = await res.json();
        const names = body.servers.map((s: any) => s.name);
        expect(names).toEqual(
            expect.arrayContaining([
                "whatsapp",
                "analytics",
                "crm",
                "automation",
            ])
        );
        for (const gone of ["email", "sms", "insta"]) expect(names).not.toContain(gone);
        // every server advertises its endpoint path
        for (const s of body.servers) expect(s.endpoint).toBe(`/mcp/${s.name}`);
    });

    test("analytics + crm servers list their tools", async () => {
        const analytics = await connectTo("/mcp/analytics");
        const aNames = (await analytics.listTools()).tools.map((t) => t.name);
        expect(aNames).toEqual(
            expect.arrayContaining(["analytics_get_api_send_limit", "analytics_list_auto_replies"])
        );
        await analytics.close();

        const crm = await connectTo("/mcp/crm");
        const cNames = (await crm.listTools()).tools.map((t) => t.name);
        expect(cNames).toEqual(
            expect.arrayContaining(["crm_list_audiences", "crm_check_opt_out", "crm_mark_opted_out", "crm_schedule_campaign", "crm_list_templates"])
        );
        await crm.close();
    });

    test("automation server lists tools and validates input", async () => {
        const automation = await connectTo("/mcp/automation");
        const call = makeCaller(automation);
        const names = (await automation.listTools()).tools.map((t) => t.name);
        expect(names).toEqual(
            expect.arrayContaining([
                "automation_get_settings",
                "automation_update_settings",
                "automation_list",
                "automation_get_config",
                "automation_save_config",
                "automation_set_enabled",
                "automation_list_flows",
                "automation_save_flow",
                "automation_delete_flow",
            ])
        );
        // T173/T174 removed (D13); automation_upsert_flow is a hidden alias (F28)
        expect(names).not.toContain("automation_get_prompt_config");
        expect(names).not.toContain("automation_upsert_flow");
        // missing required `id` → validation error (no network hit)
        const bad = await call("automation_delete_flow", {});
        expect(bad.isError).toBe(true);
        await automation.close();
    });
});

describe("MCP auth", () => {
    const initBody = {
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "auth-test", version: "1.0.0" } },
    };
    const post = (headers: Record<string, string>) =>
        fetch(`http://127.0.0.1:${basePort}/mcp/whatsapp`, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
            body: JSON.stringify(initBody),
        });

    test("refuses the HS256 token on /mcp (D5: /v1 only)", async () => {
        const { generateToken } = await import("../../server/config/src/jwt");
        const res = await post({ authorization: `Bearer ${generateToken({ userId: "owner" })}` });
        expect(res.status).toBe(401);
    });

    test("refuses a request with no credentials and points at the OAuth metadata", async () => {
        const res = await post({});
        expect(res.status).toBe(401);
        expect(res.headers.get("www-authenticate") ?? "").toContain("/.well-known/oauth-protected-resource/mcp/whatsapp");
    });

    test("refuses x-api-key on /mcp (MCP is OAuth only; the key is for REST)", async () => {
        const res = await post({ "x-api-key": MCP_API_KEY });
        expect(res.status).toBe(401);
        expect(res.headers.get("www-authenticate") ?? "").toContain("resource_metadata=");
    });

    test("refuses a phone_secret / public key on /mcp", async () => {
        const res = await post({ "x-api-key": "any-public-key" });
        expect(res.status).toBe(401);
    });

    test("refuses an OAuth token minted for another MCP server", async () => {
        const res = await post({ authorization: `Bearer ${tokens.crm}` });
        expect(res.status).toBe(401);
    });

    test("accepts the OAuth token for this server", async () => {
        const res = await post(authFor("/mcp/whatsapp"));
        expect(res.status).toBe(200);
    });

    test("refuses a token signed with another secret", async () => {
        const jwt = (await import("jsonwebtoken")).default;
        const forged = jwt.sign({ userId: "owner" }, "not-the-app-secret", { algorithm: "HS256" });
        const res = await post({ authorization: `Bearer ${forged}` });
        expect(res.status).toBe(401);
    });

    test("refuses a token with no subject", async () => {
        const jwt = (await import("jsonwebtoken")).default;
        const empty = jwt.sign({}, process.env.APP_SECRET!, { algorithm: "HS256" });
        const res = await post({ authorization: `Bearer ${empty}` });
        expect(res.status).toBe(401);
    });
});

describe("WhatsApp MCP server — client not ready", () => {
    let server2: Server;
    let mcp2: McpClient;

    beforeAll(async () => {
        const { mountMcpServers } = await import("../../server/mcp");
        const app = express();
        app.use(express.json());
        // getClient returns null → tools should fail cleanly, not crash.
        mountMcpServers(app, { getClient: () => null });
        await new Promise<void>((resolve) => {
            server2 = app.listen(0, () => resolve());
        });
        const port = (server2.address() as { port: number }).port;
        mcp2 = new McpClient({ name: "mcp-e2e-test-2", version: "1.0.0" });
        await mcp2.connect(
            new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp/whatsapp`), {
                requestInit: { headers: authFor("/mcp/whatsapp") },
            })
        );
    });

    afterAll(async () => {
        await mcp2?.close();
        await new Promise<void>((resolve) => server2?.close(() => resolve()));
    });

    test("returns a friendly error when the session is down", async () => {
        const result: any = await mcp2.callTool({ name: "wa_get_state", arguments: {} });
        expect(Boolean(result?.isError)).toBe(true);
        expect(result?.content?.[0]?.text ?? "").toContain("WhatsApp client is not ready");
    });
});
