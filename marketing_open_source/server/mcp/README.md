# MCP Suite (`src/mcp`)

Model Context Protocol servers for the marketing AI automation backend. Each
**channel is its own MCP server**, mounted at `/mcp/<name>` and registered in
`src/registry.ts`. They are pluggable anywhere — Claude Code, Cursor, Claude
Desktop — over HTTP or via the stdio bridge, the same way the Supabase MCP is.

| Server | Endpoint | Backed by |
|---|---|---|
| `whatsapp` | `/mcp/whatsapp` | `whatsapp-web.js` live session (previously-unused methods) |
| `email` | `/mcp/email` | Resend + email data-layer |
| `sms` | `/mcp/sms` | Twilio + SMS data-layer |
| `insta` | `/mcp/insta` | Meta Graph API (env-gated; net-new integration) |
| `analytics` | `/mcp/analytics` | Supabase stats / logs / automation settings (read-only) |
| `crm` | `/mcp/crm` | Supabase audiences / contacts / opt-out registry |
| `automation` | `/mcp/automation` | AI auto-reply config: settings / prompt / conditional flows |

Discovery: `GET /mcp` lists the mounted servers. A frontend page
(`marketing_ai_automation/app/(dashboard)/mcp`) lists every URL + tool.

Every tool call is audited to `mcp_tool_log` (migration `00010`) via
`enableAudit()` in each server builder — fire-and-forget, no-ops until migrated.

## Layout

| File | Role |
|---|---|
| `index.ts` | Public exports (`mountMcpServers`, registry, `whatsappService`). |
| `stdio.ts` | stdio↔HTTP bridge entrypoint (the Supabase-style plug-in). |
| `src/registry.ts` | `MCP_SERVERS[]` — one entry per server. Add new servers here. |
| `src/server.ts` | `buildMcpServer()` (WhatsApp) + `buildEmail/Sms/InstagramMcpServer()`. |
| `src/transport.ts` | `mountMcpServers()` — `/mcp/<name>` per server + `/mcp` discovery. |
| `src/auth.ts` | Auth guard: `Authorization: Bearer <JWT>` **or** `x-api-key: <MCP_API_KEY>`. |
| `src/helpers.ts` | `McpContext` + `ok()/fail()/run()` result helpers. |
| `src/whatsappService.ts` | Pure wrappers over the unused `whatsapp-web.js` methods (take a `Client`). |
| `src/instagramService.ts` | Meta Graph API wrappers (env-gated). |
| `src/tools/*` | Tool registration grouped by server: `contact/chat/message/group/miscTools` (WhatsApp), `emailTools`, `smsTools`, `instagramTools`. |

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

## Tools — Email (`/mcp/email`)

`email_send`, `email_list_audiences`, `email_get_audience`, `email_upload_contacts`,
`email_inbox_list`, `email_get_by_sender`, `email_mark_read`, `email_fetch_received`,
`email_get_received`, `email_campaign_pending_count`, `email_set_campaign_status`,
`email_unsubscribe_contact`.

## Tools — SMS (`/mcp/sms`)

`sms_send`, `sms_list_audiences`, `sms_upload_contacts`, `sms_get_settings`,
`sms_get_stats`, `sms_complete_campaign`.

## Tools — Instagram (`/mcp/insta`)

`ig_get_account`, `ig_list_media`, `ig_get_media_comments`, `ig_reply_to_comment`,
`ig_hide_comment`, `ig_get_insights`, `ig_publish_photo`, `ig_list_conversations`,
`ig_get_conversation_messages`, `ig_send_dm`. Requires `INSTAGRAM_ACCESS_TOKEN` +
`INSTAGRAM_ACCOUNT_ID` (else every tool returns a clean "not configured" error).

## Auth

Set `MCP_API_KEY` in `.env`. Clients send either:
- `Authorization: Bearer <JWT>` (same token as the REST API), or
- `x-api-key: <MCP_API_KEY>`.

## Adding a new server

1. Implement a `buildXServer()` returning an `McpServer` (mirror `server.ts`).
2. Add `{ name, title, description, build }` to `MCP_SERVERS` in `src/registry.ts`.
3. It is instantly available at `/mcp/<name>`, via the stdio bridge
   (`bun run src/mcp/stdio.ts <name>`), and in the `/mcp` discovery list.

## Integration & testing

See [`../../MCP_PLAN.md`](../../MCP_PLAN.md) §9 for Claude Code / Cursor /
Claude Desktop snippets, and [`../../mcp-tests/README.md`](../../mcp-tests/README.md)
for the end-to-end tests (`bun run test:mcp`).
