# MCP (`server/mcp`)

One Model Context Protocol server with every Marketing AI tool, at **one URL: `/mcp`** (Streamable HTTP, OAuth
sign-in), and over stdio for the local owner. Works with Claude Code, Cursor, Claude Desktop and claude.ai.

Anything under `/mcp/...` (the old per-server URLs `/mcp/whatsapp`, `/mcp/crm`, `/mcp/analytics`, `/mcp/automation`)
answers a JSON 404 naming the one URL. There is no discovery listing.

## The catalogue

`lib/mcp/catalogue.ts` (browser-safe, no imports) lists every tool: name, title, group, level and a one-line summary.
The MCP page and the Allow page read it; `defineTool` takes each tool's level from it and refuses to register a tool
that is not in it. `tests/mcp/catalogue.test.ts` fails if the catalogue and the registered tools differ.

- **Groups**: chats & inbox, messages, WhatsApp groups, contacts & audiences, templates, campaigns, automations,
  automation lists, logs & stats, settings, WhatsApp connection.
- **Levels**: `read` (changes nothing), `create` (makes something or sends a message), `edit` (changes what exists),
  `delete` (removes something for good). Annotations follow the level (`readOnlyHint` for read, `destructiveHint` for
  edit and delete, `openWorldHint` for tools that send).
- **Hidden aliases**: old tool names stay callable but are never listed (`TOOL_ALIASES`); permission, level and limits
  follow the target.

## Permission and limits

- Each connected app (one OAuth grant) has the tools the owner ticked on the Allow page (`oauth_grants.tools`).
  Tools not ticked are left out of `tools/list` and refused on call. The grant is read on every request, so an Edit on
  the MCP page applies to the next call without signing in again.
- Daily limits (`mcp_settings`, UTC day, counted in `mcp_usage`): changes a day for all apps (default 500), changes a
  day per app (200), deletes a day (20). Reads are never limited; create, edit and delete count as changes, a delete
  also as a delete. A call over a limit is refused with a plain message saying when it starts again.
- Repeat guard (`mcp_repeat_guard`): the same create-level tool with the same arguments within 120 seconds is refused;
  a create that fails releases its mark.
- There is no `confirm` argument: the delete level, the tick and the delete limit replace it.
- Only OAuth callers are limited. The stdio server runs as the owner with every tool and no limits.

Every call is logged to `mcp_tool_log` (server `mcp` or `stdio`, tool, outcome, caller kind, OAuth client, argument
names and sizes, never the text). Refusals are logged as errors with the message.

## Layout

| File | Role |
|---|---|
| `index.ts` | Public exports (`buildMcpServer`, `mountMcpServer`, `mcpAuth`, `whatsappService`). |
| `stdio.ts` | Local stdio server: every tool in-process (runs as the owner; no HTTP, no key, no limits). |
| `src/server.ts` | `buildMcpServer()`: registers every tool module on one server. |
| `src/transport.ts` | `mountMcpServer()`: sessions, host check, idle sweep on `/mcp`; JSON 404 for `/mcp/*`. |
| `src/auth.ts` | Auth guard: OAuth access tokens from `server/oauth` only, bound to `<issuer>/mcp`. |
| `src/audit.ts` | Per call: tick check, daily limits and repeat guard, audit log; filters `tools/list`. |
| `src/limits.ts` | Daily limits, usage counts and the repeat guard. |
| `src/helpers.ts` | `defineTool()` + `ok()/fail()/run()` result helpers. |
| `src/whatsappService.ts` | Wrappers over `whatsapp-web.js` methods (take a `Client`). |
| `src/tools/*` | The tools, by area: WhatsApp, analytics, CRM, automation lists, automation. |

## How it fits the architecture

The WhatsApp client is a single live session owned by the app process. MCP tools **share** it via `getClient()`
(`getIsClientReady() ? getWhatsAppClient() : null` in `server/app.ts`); they never start their own. If the session is
down, tools that need it return a clean error.

The local stdio server does **not** start a second WhatsApp session: tools that need it answer "not ready", and sends
are queued in the outbox for the running app.

## Auth

MCP is OAuth only. A client adds `<issuer>/mcp`, gets a 401 whose `WWW-Authenticate` header points at
`/.well-known/oauth-protected-resource/mcp` (scope `mcp`), and signs in through `server/oauth` and the Allow page
`/connect/consent`. Any `scope` an app asks for is accepted and ignored; the ticked tools decide what it may do.

`x-api-key` (the REST API key `MCP_API_KEY`, or the public key) and HS256 tokens from `POST /v1/auth` are refused on
`/mcp`; they are for the REST `/v1` API.

The local stdio server (`npm run --silent mcp:stdio`, run in the app folder) reads the same database, so it needs no
sign-in: whoever can start it can already read the data folder.

## Adding a tool

1. Add a row to `CATALOGUE` in `lib/mcp/catalogue.ts` (name, title, group, level, plain one-line summary), in group
   and level order.
2. Register it with `defineTool()` in the right `src/tools/*.ts` file (same name and title; set `sends: true` if
   something goes out on WhatsApp).
3. Run `npx vitest run tests/mcp/catalogue.test.ts`.

## Integration & testing

See [`../../tests/mcp/README.md`](../../tests/mcp/README.md) for the end-to-end tests (`npm test`).
