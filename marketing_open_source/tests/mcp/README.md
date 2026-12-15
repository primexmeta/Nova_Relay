# MCP end-to-end tests

End-to-end tests for MCP, kept **separate from `server/`** so they never
ship with the server build.

## What they do

`mcp.e2e.test.ts` is a true end-to-end test:

1. Boots a real Express app and mounts the one MCP server with `mountMcpServer()`
   (the same code path `app.ts` uses) over the real Streamable-HTTP transport.
2. Connects a real **MCP SDK client** over HTTP to `/mcp`, performing the
   `initialize` handshake, `tools/list`, and `tools/call`.
3. Asserts on the structured tool results across every tool group, plus:
   - input-validation errors (missing required args), and
   - the "WhatsApp client not ready" path (returns a clean error, no crash).

The live WhatsApp/Puppeteer session is replaced by `fakeClient.ts`, an in-memory
fake shaped like `whatsapp-web.js` objects — so the tests need **no browser,
phone, or real session** and run in ~2s.

## Run

```bash
npx vitest run tests/mcp
```

## Files

| File | Role |
|---|---|
| `mcp.e2e.test.ts` | The end-to-end suite (boots server, drives MCP client, asserts). |
| `catalogue.test.ts` | `lib/mcp/catalogue.ts` equals the registered tools; levels, groups, annotations. |
| `limits.test.ts` | Daily limits (all apps, per app, deletes), limit 0, the repeat guard, stdio not limited. |
| `fakeClient.ts` | In-memory fake `whatsapp-web.js` Client returning canned data. |

## Notes

- Required env vars (APP_SECRET, etc., read by `server/config/src/env.ts`) are
  defaulted to dummy values at the top of the test before the backend module is
  dynamically imported, so the suite is self-contained. Real values from `.env`
  are kept if present.
- MCP is OAuth only, so every test signs in with a real access token minted through `server/oauth`
  (`tests/oauthToken.ts`: register a client, approve the request with the tools to tick, swap the code with PKCE).
  `mintMcpToken()` ticks every tool. The "MCP auth" block checks that `x-api-key`, HS256 tokens and a token for an
  old `/mcp/<name>` URL get 401.
- To extend coverage, add canned methods to `fakeClient.ts` and new assertions.
