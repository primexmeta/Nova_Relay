# MCP Suite (`src/mcp`)

Model Context Protocol servers for the Marketing AI WhatsApp backend. Each
**area is its own MCP server**, mounted at `/mcp/<name>` and registered in
`src/registry.ts`. They are pluggable anywhere — Claude Code, Cursor, Claude
Desktop — over HTTP or via the stdio bridge, the same way any MCP server is.

| Server | Endpoint | Backed by |
|---|---|---|
| `whatsapp` | `/mcp/whatsapp` | `whatsapp-web.js` live session (previously-unused methods) |
| `analytics` | `/mcp/analytics` | Stats / logs / automation settings (read-only) |
| `crm` | `/mcp/crm` | Audiences / contacts / opt-out registry |
| `automation` | `/mcp/automation` | AI auto-reply config: settings / prompt / conditional flows |

Discovery: `GET /mcp` lists the mounted servers. A frontend page
(`app/(dashboard)/mcp`) lists every URL + tool.

Every tool call is audited to `mcp_tool_log` (migration `00010`) via
`enableAudit()` in each server builder — fire-and-forget, no-ops until migrated.

## Layout

| File | Role |
|---|---|
| `index.ts` | Public exports (`mountMcpServers`, registry, `whatsappService`). |
| `stdio.ts` | stdio↔HTTP bridge entrypoint (for clients without HTTP support). |
| `src/registry.ts` | `MCP_SERVERS[]` — one entry per server. Add new servers here. |
| `src/server.ts` | `buildMcpServer()` (WhatsApp) + `buildAnalytics/Crm/AutomationMcpServer()`. |
| `src/transport.ts` | `mountMcpServers()` — `/mcp/<name>` per server + `/mcp` discovery. |
| `src/auth.ts` | Auth guard: `Authorization: Bearer <token>` (HS256, signed with `APP_SECRET`) **or** `x-api-key` (`MCP_API_KEY` or the public WhatsApp API key). |
| `src/helpers.ts` | `McpContext` + `ok()/fail()/run()` result helpers. |
| `src/whatsappService.ts` | Pure wrappers over the unused `whatsapp-web.js` methods (take a `Client`). |
| `src/tools/*` | Tool registration grouped by server: `contact/chat/message/group/misc/whatsappMessagingTools` (WhatsApp), `analyticsTools`, `crmTools`, `automationTools`. |

## How it fits the architecture

The WhatsApp client is a single live Puppeteer session owned by the backend
process. MCP tools therefore **share** that session via `getClient()` (resolved
to `getIsClientReady() ? getWhatsAppClient() : null` in `app.ts`) — they never
spawn their own. If the session is down, every tool returns a clean error result
instead of crashing.

The stdio bridge does **not** start a second WhatsApp session; it proxies to the
running backend's HTTP endpoint, so there is always exactly one session.

## Tool groups (WhatsApp, ~55 tools)

| Group | Examples |
|---|---|
| Contacts | `wa_list_contacts`, `wa_get_contact`, `wa_get_profile_pic`, `wa_is_registered_user`, `wa_block_contact`, `wa_get_common_groups`, `wa_set_customer_note` |
| Chats | `wa_list_chats`, `wa_archive_chat`, `wa_pin_chat`, `wa_mute_chat`, `wa_mark_chat_seen`, `wa_fetch_messages`, `wa_clear_chat`, `wa_delete_chat` |
| Messages | `wa_get_message`, `wa_search_messages`, `wa_react_to_message`, `wa_reply_to_message`, `wa_forward_message`, `wa_edit_message`, `wa_delete_message`, `wa_star_message` |
| Group admin | `wa_create_group`, `wa_add_participants`, `wa_promote_participants`, `wa_set_group_subject`, `wa_get_group_invite_code`, `wa_leave_group`, `wa_approve_membership_requests` |
| Rich content | `wa_send_location`, `wa_send_poll`, `wa_get_poll_votes`, `wa_send_contact_card` |
| Labels | `wa_list_labels`, `wa_get_chat_labels`, `wa_get_chats_by_label`, `wa_set_chat_labels` |
| Presence / session | `wa_set_presence`, `wa_set_status`, `wa_set_display_name`, `wa_get_state`, `wa_get_connection_info`, `wa_get_wweb_version` |

Destructive tools (delete/leave/remove/block/clear) carry `destructiveHint`;
read-only tools carry `readOnlyHint`, so MCP clients can warn before running.

## Auth

Set `MCP_API_KEY` in `.env`. Clients send either:
- `Authorization: Bearer <token>`: an HS256 token signed with `APP_SECRET` (the portal's, or one from `POST /v1/auth`), or
- `x-api-key: <MCP_API_KEY>`, or `x-api-key: <public API key>` (the key shown on the dashboard's API page).

## Adding a new server

1. Implement a `buildXServer()` returning an `McpServer` (mirror `server.ts`).
2. Add `{ name, title, description, build }` to `MCP_SERVERS` in `src/registry.ts`.
3. It is instantly available at `/mcp/<name>`, via the stdio bridge
   (`npm run --silent mcp:stdio -- <name>`), and in the `/mcp` discovery list.

## Integration & testing

See [`../../tests/mcp/README.md`](../../tests/mcp/README.md)
for the end-to-end tests (`npm test`).
