/**
 * MCP OAuth end to end, against an in-process Express app on a temp DATA_DIR:
 * metadata, the 401 challenge, DCR and CIMD, authorize with PKCE S256, consent, token, refresh rotation and reuse,
 * revoke, audience and scope checks, and the full flow with the MCP SDK's own OAuth client.
 * The WhatsApp client is the in-memory fake; nothing is sent.
 *
 * Run:  npx vitest run tests/oauth
 */
import { test, expect, describe, beforeAll, afterAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import express from "express";
import type { Server } from "http";
import { Client as McpClient } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError, type OAuthClientProvider } from "@modelcontextprotocol/sdk/client/auth.js";
import type { OAuthClientInformationMixed, OAuthClientMetadata, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import { makeFakeClient } from "../mcp/fakeClient";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "oauth-test-"));
process.env.DATA_DIR = dataDir;
process.env.APP_SECRET ||= "test-app-secret";
const MCP_API_KEY = "oauth-test-mcp-key";
process.env.MCP_API_KEY = MCP_API_KEY;
delete process.env.DEV_LOGIN;

let httpServer: Server;
let base = "";
let oauth: typeof import("../../server/oauth");
let db: typeof import("../../lib/db");

const REDIRECT = "http://127.0.0.1:53682/callback";

const b64url = (b: Buffer) => b.toString("base64url");
const pkce = () => {
    const verifier = b64url(randomBytes(32));
    return { verifier, challenge: b64url(createHash("sha256").update(verifier).digest()) };
};

const form = (url: string, body: Record<string, string>) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });

const register = async (meta: Record<string, unknown> = {}) => {
    const res = await fetch(`${base}/oauth/register`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ client_name: "Test app", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none", ...meta }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, any> };
};

/** authorize -> consent (approved in-process, as the signed-in owner would) -> code */
const getCode = async (clientId: string, opts: { resource?: string; scopes?: ("read" | "write" | "admin")[]; redirect?: string } = {}) => {
    const { verifier, challenge } = pkce();
    const u = new URL(`${base}/oauth/authorize`);
    u.searchParams.set("response_type", "code");
    u.searchParams.set("client_id", clientId);
    u.searchParams.set("redirect_uri", opts.redirect ?? REDIRECT);
    u.searchParams.set("code_challenge", challenge);
    u.searchParams.set("code_challenge_method", "S256");
    u.searchParams.set("state", "st-1");
    u.searchParams.set("scope", "read write");
    u.searchParams.set("resource", opts.resource ?? `${base}/mcp/whatsapp`);
    const res = await fetch(u, { redirect: "manual" });
    expect(res.status).toBe(302);
    const loc = res.headers.get("location")!;
    expect(loc.startsWith("/connect/consent?req=")).toBe(true);
    const id = new URL(loc, base).searchParams.get("req")!;
    const decided = await oauth.decideConsent(id, { approve: true, scopes: opts.scopes ?? ["read", "write"] });
    if (!("redirectTo" in decided)) throw new Error(decided.error);
    const back = new URL(decided.redirectTo);
    expect(back.searchParams.get("state")).toBe("st-1");
    expect(back.searchParams.get("iss")).toBe(base);
    return { code: back.searchParams.get("code")!, verifier, requestId: id };
};

const exchange = (clientId: string, code: string, verifier: string, extra: Record<string, string> = {}) =>
    form(`${base}/oauth/token`, { grant_type: "authorization_code", client_id: clientId, code, code_verifier: verifier, redirect_uri: REDIRECT, ...extra });

const mcpInit = (endpoint: string, headers: Record<string, string>) =>
    fetch(`${base}${endpoint}`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }),
    });

beforeAll(async () => {
    oauth = await import("../../server/oauth");
    db = await import("../../lib/db");
    const { mountMcpServers } = await import("../../server/mcp");
    const app = express();
    app.use(express.json());
    app.use(oauth.createOAuthRouter());
    mountMcpServers(app, { getClient: () => makeFakeClient() });
    await new Promise<void>((resolve) => {
        httpServer = app.listen(0, "127.0.0.1", () => resolve());
    });
    base = `http://127.0.0.1:${(httpServer.address() as { port: number }).port}`;
    process.env.APP_PUBLIC_URL = base;
});

afterAll(async () => {
    oauth.setClientMetadataFetcher(null);
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
});

describe("metadata and challenge", () => {
    test("401 on /mcp carries resource_metadata and scope", async () => {
        const res = await mcpInit("/mcp/crm", {});
        expect(res.status).toBe(401);
        const h = res.headers.get("www-authenticate")!;
        expect(h).toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp/crm"`);
        expect(h).toContain('scope="read write"');
    });

    test("protected-resource metadata names the exact server URL", async () => {
        const prm = await (await fetch(`${base}/.well-known/oauth-protected-resource/mcp/crm`)).json();
        expect(prm.resource).toBe(`${base}/mcp/crm`);
        expect(prm.authorization_servers).toEqual([base]);
        expect(prm.bearer_methods_supported).toEqual(["header"]);
        expect((await fetch(`${base}/.well-known/oauth-protected-resource/mcp/nope`)).status).toBe(404);
    });

    test("authorization-server metadata", async () => {
        const as = await (await fetch(`${base}/.well-known/oauth-authorization-server`)).json();
        expect(as.issuer).toBe(base);
        expect(as.code_challenge_methods_supported).toEqual(["S256"]);
        expect(as.client_id_metadata_document_supported).toBe(true);
        expect(as.authorization_response_iss_parameter_supported).toBe(true);
        expect(as.token_endpoint).toBe(`${base}/oauth/token`);
        expect(as.scopes_supported).toEqual(expect.arrayContaining(["read", "write", "admin", "offline_access"]));
    });

    test("off when dev sign-in is on and the issuer is not loopback", async () => {
        process.env.DEV_LOGIN = "1";
        process.env.APP_PUBLIC_URL = "https://example.com";
        try {
            expect((await fetch(`${base}/.well-known/oauth-authorization-server`)).status).toBe(404);
        } finally {
            delete process.env.DEV_LOGIN;
            process.env.APP_PUBLIC_URL = base;
        }
    });

    test("x-api-key is refused on /mcp (OAuth only) and the 401 points at the metadata", async () => {
        const res = await mcpInit("/mcp/whatsapp", { "x-api-key": MCP_API_KEY });
        expect(res.status).toBe(401);
        expect(res.headers.get("www-authenticate") ?? "").toContain(`resource_metadata="${base}/.well-known/oauth-protected-resource/mcp/whatsapp"`);
    });

    test("an HS256 token from POST /v1/auth is refused on /mcp", async () => {
        const { generateToken } = await import("../../server/config/src/jwt");
        const res = await mcpInit("/mcp/crm", { authorization: `Bearer ${generateToken({ userId: "owner" })}` });
        expect(res.status).toBe(401);
    });
});

describe("registration", () => {
    test("DCR refuses http redirects off localhost and javascript: URIs", async () => {
        expect((await register({ redirect_uris: ["http://evil.example.com/cb"] })).body.error).toBe("invalid_redirect_uri");
        expect((await register({ redirect_uris: ["javascript:alert(1)"] })).status).toBe(400);
    });

    test("DCR issues a secret for confidential clients only", async () => {
        const pub = await register();
        expect(pub.status).toBe(201);
        expect(pub.body.client_secret).toBeUndefined();
        const conf = await register({ token_endpoint_auth_method: "client_secret_post" });
        expect(conf.body.client_secret).toMatch(/^mkt_cs_/);
    });

    test("CIMD: client_id mismatch and private address are refused, a good document works", async () => {
        const url = "https://apps.example.com/oauth/client.json";
        oauth.setClientMetadataFetcher(async () => ({ client_id: "https://other.example.com/x.json", redirect_uris: [REDIRECT] }));
        const auth = (clientId: string) => {
            const u = new URL(`${base}/oauth/authorize`);
            const { challenge } = pkce();
            Object.entries({ response_type: "code", client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: "S256", resource: `${base}/mcp/crm` })
                .forEach(([k, v]) => u.searchParams.set(k, v));
            return fetch(u, { redirect: "manual" });
        };
        const mismatch = await auth(url);
        expect(mismatch.status).toBe(400);
        expect(await mismatch.text()).toContain("does not match");

        oauth.setClientMetadataFetcher(null);
        const priv = await auth("https://127.0.0.1/client.json");
        expect(priv.status).toBe(400);
        expect(await priv.text()).toContain("own network");

        oauth.setClientMetadataFetcher(async () => ({ client_id: url, client_name: "Doc app", redirect_uris: [REDIRECT], token_endpoint_auth_method: "none" }));
        const good = await auth(url);
        expect(good.status).toBe(302);
        expect(good.headers.get("location")).toMatch(/^\/connect\/consent\?req=/);
        oauth.setClientMetadataFetcher(null);
    });

    test("redirect URI: any port on loopback, exact elsewhere", async () => {
        const { body } = await register({ redirect_uris: [REDIRECT, "https://app.example.com/cb"] });
        const { code } = await getCode(body.client_id, { redirect: "http://127.0.0.1:61000/callback" });
        expect(code).toMatch(/^mkt_ac_/);
        const u = new URL(`${base}/oauth/authorize`);
        Object.entries({ response_type: "code", client_id: body.client_id, redirect_uri: "https://app.example.com/cb2", code_challenge: pkce().challenge, code_challenge_method: "S256", resource: `${base}/mcp/crm` })
            .forEach(([k, v]) => u.searchParams.set(k, v));
        expect((await fetch(u, { redirect: "manual" })).status).toBe(400);
    });

    test("missing PKCE or an unknown resource goes back to the app as an error", async () => {
        const { body } = await register();
        const u = new URL(`${base}/oauth/authorize`);
        Object.entries({ response_type: "code", client_id: body.client_id, redirect_uri: REDIRECT, state: "s", resource: `${base}/mcp/crm` }).forEach(([k, v]) => u.searchParams.set(k, v));
        const noPkce = await fetch(u, { redirect: "manual" });
        expect(new URL(noPkce.headers.get("location")!).searchParams.get("error")).toBe("invalid_request");
        u.searchParams.set("code_challenge", pkce().challenge);
        u.searchParams.set("code_challenge_method", "S256");
        u.searchParams.set("resource", "https://elsewhere.example.com/mcp/crm");
        const badTarget = await fetch(u, { redirect: "manual" });
        const loc = new URL(badTarget.headers.get("location")!);
        expect(loc.searchParams.get("error")).toBe("invalid_target");
        expect(loc.searchParams.get("iss")).toBe(base);
    });
});

describe("tokens", () => {
    test("PKCE failure and code reuse", async () => {
        const { body } = await register();
        const first = await getCode(body.client_id);
        const bad = await exchange(body.client_id, first.code, pkce().verifier);
        expect(bad.status).toBe(400);
        expect((await bad.json()).error).toBe("invalid_grant");

        const second = await getCode(body.client_id);
        const ok = await exchange(body.client_id, second.code, second.verifier);
        expect(ok.status).toBe(200);
        expect(ok.headers.get("cache-control")).toContain("no-store");
        const tokens = await ok.json();
        expect(tokens.access_token).toMatch(/^mkt_at_/);
        expect(tokens.refresh_token).toMatch(/^mkt_rt_/);
        expect(tokens.expires_in).toBe(3600);
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${tokens.access_token}` })).status).toBe(200);

        // reuse: refused, and what the code issued is revoked
        const again = await exchange(body.client_id, second.code, second.verifier);
        expect((await again.json()).error).toBe("invalid_grant");
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${tokens.access_token}` })).status).toBe(401);
    });

    test("a token works only on the MCP server it was issued for", async () => {
        const { body } = await register();
        const c = await getCode(body.client_id, { resource: `${base}/mcp/whatsapp` });
        const t = await (await exchange(body.client_id, c.code, c.verifier)).json();
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${t.access_token}` })).status).toBe(200);
        const wrong = await mcpInit("/mcp/crm", { authorization: `Bearer ${t.access_token}` });
        expect(wrong.status).toBe(401);
        expect(wrong.headers.get("www-authenticate")).toContain('error="invalid_token"');
    });

    test("refresh rotates; a retry within 60 s gets the same pair; later reuse revokes the grant", async () => {
        const { body } = await register();
        const c = await getCode(body.client_id);
        const t1 = await (await exchange(body.client_id, c.code, c.verifier)).json();

        const r1 = await form(`${base}/oauth/token`, { grant_type: "refresh_token", client_id: body.client_id, refresh_token: t1.refresh_token });
        expect(r1.status).toBe(200);
        const t2 = await r1.json();
        expect(t2.refresh_token).not.toBe(t1.refresh_token);

        const retry = await (await form(`${base}/oauth/token`, { grant_type: "refresh_token", client_id: body.client_id, refresh_token: t1.refresh_token })).json();
        expect(retry.access_token).toBe(t2.access_token);
        expect(retry.refresh_token).toBe(t2.refresh_token);

        // pretend the rotation was two minutes ago
        const hash = createHash("sha256").update(t1.refresh_token).digest("hex");
        await db.getDb().from("oauth_tokens").update({ rotated_at: new Date(Date.now() - 120_000).toISOString() }).eq("token_hash", hash);
        const reuse = await form(`${base}/oauth/token`, { grant_type: "refresh_token", client_id: body.client_id, refresh_token: t1.refresh_token });
        expect((await reuse.json()).error).toBe("invalid_grant");
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${t2.access_token}` })).status).toBe(401);
        const after = await form(`${base}/oauth/token`, { grant_type: "refresh_token", client_id: body.client_id, refresh_token: t2.refresh_token });
        expect((await after.json()).error).toBe("invalid_grant");
    });

    test("revoke endpoint and dashboard revoke", async () => {
        const { body } = await register();
        const c = await getCode(body.client_id);
        const t = await (await exchange(body.client_id, c.code, c.verifier)).json();
        const r = await form(`${base}/oauth/revoke`, { client_id: body.client_id, token: t.access_token });
        expect(r.status).toBe(200);
        expect((await form(`${base}/oauth/revoke`, { client_id: body.client_id, token: "mkt_at_unknown" })).status).toBe(200);
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${t.access_token}` })).status).toBe(401);

        const c2 = await getCode(body.client_id);
        const t2 = await (await exchange(body.client_id, c2.code, c2.verifier)).json();
        const listed = await oauth.listConnectedApps();
        if (!("data" in listed)) throw new Error(listed.error);
        const app = listed.data.find((a) => a.client_id === body.client_id)!;
        expect(app.server).toBe("whatsapp");
        expect(app.scopes).toEqual(["read", "write"]);
        expect("ok" in (await oauth.revokeGrant(app.grant_id))).toBe(true);
        expect((await mcpInit("/mcp/whatsapp", { authorization: `Bearer ${t2.access_token}` })).status).toBe(401);
    });

    test("confidential client must send its secret", async () => {
        const { body } = await register({ token_endpoint_auth_method: "client_secret_post" });
        const c = await getCode(body.client_id);
        const noSecret = await exchange(body.client_id, c.code, c.verifier);
        expect(noSecret.status).toBe(401);
        expect((await noSecret.json()).error).toBe("invalid_client");
    });

    test("a tools/call outside the token's scopes gets 403 insufficient_scope", async () => {
        const { body } = await register();
        const c = await getCode(body.client_id, { scopes: ["read"] });
        const t = await (await exchange(body.client_id, c.code, c.verifier)).json();
        const client = new McpClient({ name: "scope-test", version: "1" });
        await client.connect(new StreamableHTTPClientTransport(new URL(`${base}/mcp/whatsapp`), { requestInit: { headers: { authorization: `Bearer ${t.access_token}` } } }));
        const sessionId = (client.transport as StreamableHTTPClientTransport).sessionId!;
        const res = await fetch(`${base}/mcp/whatsapp`, {
            method: "POST",
            headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${t.access_token}`, "mcp-session-id": sessionId, "mcp-protocol-version": "2025-06-18" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name: "wa_leave_group", arguments: { groupId: "1@g.us", confirm: true } } }),
        });
        expect(res.status).toBe(403);
        const h = res.headers.get("www-authenticate")!;
        expect(h).toContain('error="insufficient_scope"');
        expect(h).toContain("admin");
        const tools = await client.listTools();
        expect(tools.tools.some((x) => x.name === "wa_leave_group")).toBe(false);
        await client.close();
    });
});

describe("full flow with the MCP SDK OAuth client", () => {
    test("discover, register, authorize with PKCE, consent, token, call a tool", async () => {
        let info: OAuthClientInformationMixed | undefined;
        let tokens: OAuthTokens | undefined;
        let verifier = "";
        let authUrl: URL | undefined;
        const provider: OAuthClientProvider = {
            get redirectUrl() { return REDIRECT; },
            get clientMetadata(): OAuthClientMetadata {
                return { client_name: "SDK test", redirect_uris: [REDIRECT], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" };
            },
            clientInformation: () => info,
            saveClientInformation: (i) => { info = i; },
            tokens: () => tokens,
            saveTokens: (t) => { tokens = t; },
            redirectToAuthorization: (u) => { authUrl = u; },
            saveCodeVerifier: (v) => { verifier = v; },
            codeVerifier: () => verifier,
        };
        const serverUrl = new URL(`${base}/mcp/whatsapp`);
        const transport = new StreamableHTTPClientTransport(serverUrl, { authProvider: provider });
        const first = new McpClient({ name: "sdk-oauth", version: "1" });
        await expect(first.connect(transport)).rejects.toBeInstanceOf(UnauthorizedError);
        expect(authUrl).toBeDefined();
        expect(authUrl!.searchParams.get("code_challenge_method")).toBe("S256");
        expect(authUrl!.searchParams.get("resource")).toBe(`${base}/mcp/whatsapp`);

        // the browser: authorize -> consent (owner approves) -> back to the app
        const res = await fetch(authUrl!, { redirect: "manual" });
        const id = new URL(res.headers.get("location")!, base).searchParams.get("req")!;
        const decided = await oauth.decideConsent(id, { approve: true, scopes: ["read", "write"] });
        if (!("redirectTo" in decided)) throw new Error(decided.error);
        await transport.finishAuth(new URL(decided.redirectTo).searchParams.get("code")!);
        expect(tokens?.access_token).toMatch(/^mkt_at_/);

        const client = new McpClient({ name: "sdk-oauth", version: "1" });
        await client.connect(new StreamableHTTPClientTransport(serverUrl, { authProvider: provider }));
        const listed = await client.listTools();
        expect(listed.tools.some((t) => t.name === "wa_get_state")).toBe(true);
        const state: any = await client.callTool({ name: "wa_get_state", arguments: {} });
        expect(state.isError).toBeFalsy();

        // the consent request cannot be answered twice
        expect("error" in (await oauth.decideConsent(id, { approve: true, scopes: ["read"] }))).toBe(true);
        await client.close();
    });
});
