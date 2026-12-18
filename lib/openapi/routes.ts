// The one list of REST routes. /v1/openapi.json and the dashboard API docs page are both built from it, and
// tests/openapi/routes.test.ts fails when it and the mounted Express routes disagree (method, path or scope).
// Pure data: no imports from server/ so the Next.js page can use it too.

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
export type RouteScope = "read" | "write" | "admin"

export interface Field {
  name: string
  type: "string" | "integer" | "number" | "boolean" | "array" | "object" | "file"
  required?: boolean
  description?: string
}

export interface RouteDoc {
  method: HttpMethod
  /** Express style: /v1/audience/:id */
  path: string
  tag: string
  summary: string
  /** null = no API credentials (still may have its own check, see notes) */
  scope: RouteScope | null
  /** the public API key and /v1/auth tokens reach it */
  publicKey?: boolean
  /** something goes out on WhatsApp or other people can see it */
  sends?: boolean
  /** cannot be undone */
  deletes?: boolean
  /** calls a paid AI model; 20 a minute per credential */
  costsAi?: boolean
  query?: Field[]
  body?: Field[]
  bodyType?: "json" | "multipart"
  notes?: string
  /** example success body */
  example?: string
}

const s = (name: string, description?: string, required = false): Field => ({ name, type: "string", required, description })
const S = (name: string, description?: string): Field => s(name, description, true)
const i = (name: string, description?: string, required = false): Field => ({ name, type: "integer", required, description })
const b = (name: string, description?: string, required = false): Field => ({ name, type: "boolean", required, description })
const a = (name: string, description?: string, required = false): Field => ({ name, type: "array", required, description })
const o = (name: string, description?: string, required = false): Field => ({ name, type: "object", required, description })

const TEMPLATE_PAYLOAD_NOTES =
  'With a message_type other than text, message_body (if any) is sent first as its own message, then the item. payload for poll: {"question", "options": [2-12], "allow_multiple"}; event: {"name", "start" (ISO date-time), "end", "description", "location", "call": "none"|"voice"|"video"}; location: {"latitude", "longitude", "name", "address", "url"}; contact: {"name", "phone" (with country code), "company", "email"}.'

const limit = i("limit", "Page size")
const offset = i("offset", "Rows to skip")
const page = [i("page", "Page number, from 1"), i("page_size", "1-200")]
const cardConfig = o("config", "Card config; the saved one is used when left out")

export const TAGS: { name: string; description: string }[] = [
  { name: "Auth", description: "Tokens, health and this spec." },
  { name: "Messaging", description: "The public sending routes: queue a message, groups, number check, the outbox." },
  { name: "Inbox", description: "What the dashboard inbox shows and does. Most write routes act on WhatsApp at once." },
  { name: "Contacts", description: "The Contacts page, audiences and their contacts, linked groups, opt-outs." },
  { name: "Templates", description: "Message templates and template media." },
  { name: "Campaigns", description: "Bulk sends to an audience." },
  { name: "Automations", description: "The 21 automation cards, master settings, previews and send-now actions, conditional flows." },
  { name: "Automation lists", description: "What the automations collect: leads, bookings, tickets, feedback, tags." },
  { name: "Webhook contacts", description: "Numbers whose messages are forwarded to your webhook, and the inbound webhook." },
  { name: "Logs", description: "Send logs, automation replies, AI calls and cost, and calls made by connected AI apps." },
  { name: "Connection", description: "The WhatsApp session, the QR link step and settings." },
  { name: "Tools", description: "Every MCP tool over REST: group admin, WhatsApp labels, customer notes, contact details and the rest. Same arguments and answers as MCP." },
]

export const ROUTES: RouteDoc[] = [
  // Auth
  { method: "GET", path: "/health", tag: "Auth", summary: "Liveness check", scope: null, example: `{ "status": "ok" }` },
  {
    method: "POST", path: "/v1/auth", tag: "Auth", summary: "Exchange your phone number and API secret for a 30-minute token", scope: null, publicKey: true,
    body: [S("phone_number"), S("phone_secret", "The API key from the API Keys page")],
    notes: "10 tries a minute per IP and phone number. Wrong number or secret: 401 { \"error\": \"invalid_credentials\", \"message\": \"Invalid phone number or secret\" }. Missing field: 400 { \"error\": \"missing_fields\", ... }. The token has the same limits as the public key.",
    example: `{ "success": true, "token": "eyJhbGciOi...", "expires_in": "30m", "token_type": "Bearer" }`,
  },
  { method: "GET", path: "/v1/openapi.json", tag: "Auth", summary: "This API as an OpenAPI 3.1 document", scope: null },
  {
    method: "GET", path: "/v1/me", tag: "Auth", summary: "Which key you are using", scope: "read", publicKey: true,
    example: `{ "kind": "public_key", "scopes": ["read", "write"], "public_routes_only": true }`,
  },

  // Messaging (public)
  {
    method: "POST", path: "/v1/message", tag: "Messaging", summary: "Queue a message to a number", scope: "write", publicKey: true, sends: true,
    body: [S("phone_number", "With country code, e.g. +971501234567"), s("message", "Text; needed unless media_url is given"), s("media_url", "Public URL of an image, PDF or document")],
    notes: "Sent by the background worker within about a minute, within the API send limits and cooldowns set in Settings. A number that replied STOP or was unsubscribed is not sent to: the outbox row is marked failed (see GET /v1/outbox). Errors: 400 { \"error\": \"invalid_input\", \"message\": \"phone_number is required\" }.",
    example: `{ "success": true, "messageId": "6f1c...", "status": "pending", "timestamp": "2026-12-15T10:00:00.000Z" }`,
  },
  {
    method: "GET", path: "/v1/outbox", tag: "Messaging", summary: "Queued outgoing messages and their status", scope: "read",
    notes: "Only messages queued for sending (POST /v1/message, wa_send_text, wa_send_media). Received messages are not listed here; read them from the inbox routes.",
    query: [s("status", "pending, sent or failed"), s("to_number"), i("limit", "1-200, default 50")],
    example: `{ "success": true, "count": 1, "messages": [{ "id": "6f1c...", "to_number": "+9715...", "status": "sent" }] }`,
  },
  {
    method: "GET", path: "/v1/groups", tag: "Messaging", summary: "List the WhatsApp groups you are in", scope: "read", publicKey: true,
    notes: "503 { \"error\": \"not_ready\", ... } while WhatsApp is starting.",
    example: `{ "success": true, "count": 1, "groups": [{ "id": "120363...@g.us", "name": "Team" }] }`,
  },
  {
    method: "POST", path: "/v1/groups/send", tag: "Messaging", summary: "Send a message to a group now", scope: "write", publicKey: true, sends: true,
    body: [S("group_id", "e.g. 120363...@g.us"), s("message"), s("media_url")],
    notes: "Goes out at once, not through the queue. When the send fails, a notice (\"Failed to send API message to group ...\" and the error) is also posted into every group set as an API log group in Settings > Log groups. A group id that is not a WhatsApp group id (ending in @g.us) is 400; a group you are not in or that does not exist is 404 { \"error\": \"not_found\", ... }; a failed send is 500 { \"error\": \"internal\", \"message\": \"Could not send the message to the group.\" }.",
    example: `{ "success": true, "messageId": "true_120363...@g.us_3EB0...", "timestamp": 1765792800, "groupName": "Team" }`,
  },
  {
    method: "POST", path: "/v1/validate-number", tag: "Messaging", summary: "Is this number on WhatsApp", scope: "read", publicKey: true,
    body: [S("phone_number")],
    example: `{ "success": true, "isWhatsAppNumber": true, "phone_number": "+9715...", "whatsapp_id": "9715...@c.us", "message": "Number is registered on WhatsApp" }`,
  },

  // Inbox reads
  {
    method: "GET", path: "/v1/inbox/conversations", tag: "Inbox", summary: "List inbox conversations", scope: "read",
    query: [b("unread"), b("archived"), b("favorite"), b("pinned"), b("is_group"), b("blocked"), s("label", "A dashboard list name"), s("status", "open or closed"), s("search", "Name, phone or chat id"), i("limit", "1-500"), offset],
  },
  { method: "GET", path: "/v1/inbox/conversations/:id", tag: "Inbox", summary: "One conversation (row id or WhatsApp chat id)", scope: "read" },
  {
    method: "GET", path: "/v1/inbox/conversations/:id/messages", tag: "Inbox", summary: "A conversation's messages, paged", scope: "read",
    query: [s("before", "Message id or ISO time"), s("after", "Message id or ISO time"), i("limit", "1-200")],
    notes: "The answer has next_before and next_after cursors.",
  },
  {
    method: "GET", path: "/v1/inbox/messages/search", tag: "Inbox", summary: "Search messages: text, media or starred", scope: "read",
    query: [s("q"), s("kind", "text, media or starred"), s("media_type"), s("conversation_id"), i("limit", "1-200")],
  },

  // Inbox actions
  { method: "POST", path: "/v1/inbox/send", tag: "Inbox", summary: "Send text in a conversation", scope: "write", sends: true, body: [S("conversation_id"), S("text"), s("client_ref"), s("reply_to", "Message id to quote")] },
  { method: "POST", path: "/v1/inbox/media", tag: "Inbox", summary: "Send a file in a conversation", scope: "write", sends: true, bodyType: "multipart", body: [{ name: "file", type: "file", required: true }, S("conversation_id"), s("caption"), s("client_ref")] },
  {
    method: "POST", path: "/v1/inbox/compose", tag: "Inbox", summary: "Send a poll, contact card or event", scope: "write", sends: true,
    body: [S("conversation_id"), S("kind", "contact, poll or event"), s("contact_conversation_id", "contact"), s("question", "poll"), a("options", "poll: 2-12"), b("multiple", "poll"), s("name", "event"), s("start", "event, ISO time"), s("end", "event"), s("description", "event"), s("location", "event")],
  },
  { method: "POST", path: "/v1/inbox/react", tag: "Inbox", summary: "React to a message (empty emoji removes it)", scope: "write", sends: true, body: [S("message_id"), S("emoji")] },
  { method: "POST", path: "/v1/inbox/edit", tag: "Inbox", summary: "Edit your own text message (within 15 minutes)", scope: "write", sends: true, body: [S("message_id"), S("text")] },
  { method: "POST", path: "/v1/inbox/forward", tag: "Inbox", summary: "Forward a message to another conversation", scope: "write", sends: true, body: [S("message_id"), S("conversation_id")] },
  { method: "POST", path: "/v1/inbox/delete", tag: "Inbox", summary: "Delete a message, for you or for everyone", scope: "admin", deletes: true, body: [S("message_id"), b("everyone", "true = delete on WhatsApp for both sides")] },
  { method: "POST", path: "/v1/inbox/read", tag: "Inbox", summary: "Mark a conversation read (sends read receipts)", scope: "write", body: [S("conversation_id")] },
  { method: "POST", path: "/v1/inbox/star", tag: "Inbox", summary: "Star or unstar a message", scope: "write", body: [S("message_id"), { name: "starred", type: "boolean", required: true }] },
  { method: "POST", path: "/v1/inbox/typing", tag: "Inbox", summary: "Show \"typing...\" to the contact for a few seconds", scope: "write", sends: true, body: [S("conversation_id")] },
  { method: "POST", path: "/v1/inbox/info", tag: "Inbox", summary: "Delivered and read times of one of your messages", scope: "read", body: [S("message_id")] },
  { method: "POST", path: "/v1/inbox/start", tag: "Inbox", summary: "Find or create a conversation (nothing is sent)", scope: "write", body: [s("phone"), s("name"), s("chat_id", "Instead of phone")] },
  { method: "POST", path: "/v1/inbox/update", tag: "Inbox", summary: "Rename, open or close a conversation, set its lists", scope: "write", body: [S("conversation_id"), s("name"), s("status", "open or closed"), a("labels")] },
  {
    method: "POST", path: "/v1/inbox/chat", tag: "Inbox", summary: "Chat options: pin, archive, mute, unread, favorite, clear, delete, leave", scope: "write",
    body: [S("conversation_id"), S("action", "pin, unpin, archive, unarchive, mute, unmute, mark_unread, favorite, unfavorite, clear, delete, leave"), i("hours", "mute: 8, 168 or 0 for always")],
    notes: "clear, delete and leave cannot be undone and need the API key.",
  },
  { method: "POST", path: "/v1/inbox/block", tag: "Inbox", summary: "Block or unblock the contact", scope: "admin", body: [S("conversation_id"), { name: "blocked", type: "boolean", required: true }] },
  { method: "POST", path: "/v1/inbox/contact", tag: "Inbox", summary: "Refresh the contact's name and photo", scope: "write", body: [S("conversation_id"), b("force", "Skip the 2-minute wait")] },
  { method: "POST", path: "/v1/inbox/senders", tag: "Inbox", summary: "Name, number and photo for group members", scope: "read", body: [a("ids", "Up to 100 WhatsApp ids", true)] },
  { method: "POST", path: "/v1/inbox/person", tag: "Inbox", summary: "A group member's chat or live profile", scope: "read", body: [S("id")] },
  { method: "POST", path: "/v1/inbox/profile", tag: "Inbox", summary: "Groups you share with a contact", scope: "read", body: [S("conversation_id")] },
  { method: "POST", path: "/v1/inbox/sync", tag: "Inbox", summary: "Import the phone's chats into the inbox (nothing is sent)", scope: "write" },
  { method: "POST", path: "/v1/inbox/history", tag: "Inbox", summary: "Load a chat's older messages from the phone (nothing is sent)", scope: "write", body: [S("conversation_id"), i("limit", "How many of the newest messages to have in total, 20 to 1000 (default 100)")] },

  // Contacts and audiences
  { method: "GET", path: "/v1/contacts", tag: "Contacts", summary: "Contacts page list", scope: "read", query: [s("search"), s("audience_id"), limit, offset] },
  { method: "POST", path: "/v1/contacts", tag: "Contacts", summary: "Add a contact", scope: "write", body: [S("audience_id"), S("phone_number"), s("name"), b("ai_auto_reply")] },
  { method: "PATCH", path: "/v1/contacts/:id", tag: "Contacts", summary: "Edit a contact or switch its AI reply on or off", scope: "write", body: [b("ai_auto_reply"), s("name"), s("phone_number"), o("custom_fields")] },
  {
    method: "GET", path: "/v1/audience", tag: "Contacts", summary: "List audiences with contact counts", scope: "read", publicKey: true,
    example: `{ "success": true, "count": 1, "audiences": [{ "id": "9b2e...", "name": "Leads", "is_group": false, "contact_count": 120 }] }`,
  },
  { method: "POST", path: "/v1/audience", tag: "Contacts", summary: "Create an audience", scope: "write", body: [S("name"), s("description"), b("is_group")] },
  {
    method: "POST", path: "/v1/audience/upload-contacts", tag: "Contacts", summary: "Add contacts to an audience", scope: "write", publicKey: true,
    body: [o("audiences", "{ id }: the audience", true), a("contacts", "[{ phone_number, name?, company_name? }]", true)],
    notes: "A number already in this audience is reported per row in errors; the same number may be in other audiences. Bodies up to 5 MB.",
    example: `{ "success": true, "total": 2, "uploaded": 1, "failed": 1, "contacts": [...], "errors": [{ "contact": { "phone_number": "+9715..." }, "error": "Already in this audience", "errorCode": "duplicate_contact_found" }] }`,
  },
  { method: "GET", path: "/v1/audience/:id", tag: "Contacts", summary: "An audience and a page of its contacts", scope: "read", query: [i("limit", "1-500"), offset] },
  { method: "DELETE", path: "/v1/audience/:id", tag: "Contacts", summary: "Delete an audience with its contacts and linked groups", scope: "admin", deletes: true },
  { method: "PATCH", path: "/v1/audience/:id/contacts/:contactId", tag: "Contacts", summary: "Edit an audience contact", scope: "write", body: [s("phone_number"), s("name"), s("company_name"), s("subscription_status"), o("custom_fields")] },
  { method: "POST", path: "/v1/audience/:id/contacts/delete", tag: "Contacts", summary: "Delete contacts from an audience", scope: "admin", deletes: true, body: [a("contact_ids", undefined, true)] },
  { method: "POST", path: "/v1/audience/:id/contacts/unsubscribe", tag: "Contacts", summary: "Unsubscribe contacts", scope: "write", body: [a("contact_ids", undefined, true)] },
  { method: "GET", path: "/v1/audience/:id/groups", tag: "Contacts", summary: "WhatsApp groups linked to an audience", scope: "read" },
  { method: "POST", path: "/v1/audience/:id/groups", tag: "Contacts", summary: "Link WhatsApp groups", scope: "write", body: [a("groups", "[{ group_id, group_name? }]", true)] },
  { method: "DELETE", path: "/v1/audience/:id/groups/:groupId", tag: "Contacts", summary: "Unlink a group (the group itself is untouched)", scope: "write" },
  { method: "GET", path: "/v1/opt-outs/check", tag: "Contacts", summary: "Is a number opted out (STOP reply or unsubscribed)", scope: "read", query: [S("contact", "Phone number or WhatsApp id")] },
  { method: "POST", path: "/v1/opt-outs", tag: "Contacts", summary: "Opt a number out of every one-to-one send", scope: "write", body: [S("contact")] },

  // Templates and media
  { method: "GET", path: "/v1/templates", tag: "Templates", summary: "List templates", scope: "read" },
  { method: "GET", path: "/v1/templates/:id", tag: "Templates", summary: "One template", scope: "read" },
  { method: "POST", path: "/v1/templates", tag: "Templates", summary: "Create a template", scope: "write", body: [S("name"), s("description"), s("message_body"), s("media_url", "text templates only"), s("message_type", "text (default), poll, event, location or contact"), o("payload", "the poll, event, location or contact card; see the notes")], notes: TEMPLATE_PAYLOAD_NOTES },
  { method: "PATCH", path: "/v1/templates/:id", tag: "Templates", summary: "Update a template (only the fields given)", scope: "write", body: [s("name"), s("description"), s("message_body"), s("media_url"), s("message_type"), o("payload")], notes: TEMPLATE_PAYLOAD_NOTES },
  { method: "DELETE", path: "/v1/templates/:id", tag: "Templates", summary: "Delete a template", scope: "admin", deletes: true },
  {
    method: "POST", path: "/v1/media", tag: "Templates", summary: "Upload a file and get a /files/... URL", scope: "write", bodyType: "multipart",
    body: [{ name: "file", type: "file", description: "Or send JSON { url, filename? } instead" }],
    notes: "Image, PDF or Word, 5 MB at most. A URL must be public: local and private addresses are refused.",
  },

  // Campaigns
  { method: "GET", path: "/v1/campaigns", tag: "Campaigns", summary: "List campaigns with stats", scope: "read", query: [s("status"), limit] },
  { method: "GET", path: "/v1/campaigns/:id/poll-results", tag: "Campaigns", summary: "Votes on the poll a campaign sent", scope: "read", notes: "404 when the campaign did not send a poll and nobody voted." },
  { method: "GET", path: "/v1/campaigns/:id", tag: "Campaigns", summary: "Campaign details, stats and send log", scope: "read", query: [i("log_limit")] },
  { method: "POST", path: "/v1/campaigns/preflight", tag: "Campaigns", summary: "Check an audience before scheduling", scope: "read", body: [S("audience_id"), S("template_id")], notes: "Reports how many contacts would be sent to and how many are opted out." },
  {
    method: "POST", path: "/v1/campaigns", tag: "Campaigns", summary: "Create a campaign", scope: "write", sends: true,
    body: [S("audience_id"), S("template_id"), s("name"), s("mode", "new (default) or all"), a("contact_ids"), i("delay_min_minutes", "0-10080"), i("delay_max_minutes", "0-10080")],
    notes: "Created as scheduled; it sends to the whole audience once its status is set to active. Opted-out numbers are left out.",
  },
  { method: "POST", path: "/v1/campaigns/:id/status", tag: "Campaigns", summary: "Start, pause, resume or complete", scope: "write", sends: true, body: [S("status", "active, paused, completed or inactive")] },
  { method: "POST", path: "/v1/campaigns/:id/resend", tag: "Campaigns", summary: "A new campaign to every subscribed contact", scope: "write", sends: true, body: [s("name")] },
  { method: "DELETE", path: "/v1/campaigns/:id", tag: "Campaigns", summary: "Delete a campaign", scope: "admin", deletes: true },

  // Automations
  { method: "GET", path: "/v1/automations", tag: "Automations", summary: "The 21 cards: enabled, channel, updated", scope: "read" },
  { method: "GET", path: "/v1/automations/status", tag: "Automations", summary: "Worker, WhatsApp and AI status, every card's on/off", scope: "read" },
  { method: "GET", path: "/v1/automations/settings", tag: "Automations", summary: "Master switches", scope: "read" },
  { method: "PUT", path: "/v1/automations/settings", tag: "Automations", summary: "Save master switches", scope: "write", body: [b("ai_enabled"), b("conditional_enabled"), i("ai_reply_delay_seconds", "0-3600")] },
  { method: "GET", path: "/v1/automations/:key", tag: "Automations", summary: "A card's config", scope: "read", notes: "key is a card key with underscores, e.g. prompt_based, command_based. Anything else is 404." },
  { method: "PUT", path: "/v1/automations/:key", tag: "Automations", summary: "Save a card's config (dashboard validation)", scope: "write", body: [o("config", undefined, true), b("enabled"), s("channel")] },
  { method: "POST", path: "/v1/automations/:key/enabled", tag: "Automations", summary: "Switch a card on or off", scope: "write", sends: true, body: [{ name: "enabled", type: "boolean", required: true }, s("channel")], notes: "Switching a card on makes the bot act on WhatsApp." },
  { method: "POST", path: "/v1/automations/ai-builder/generate", tag: "Automations", summary: "AI draft of a flow (nothing saved)", scope: "write", costsAi: true, body: [S("prompt"), o("current", "A flow to edit")] },
  { method: "POST", path: "/v1/automations/prompt-based/preview", tag: "Automations", summary: "Preview the AI reply card", scope: "read", costsAi: true, body: [cardConfig, a("conversation", "[{ from, text }]", true), s("test_number")] },
  { method: "POST", path: "/v1/automations/faq/preview", tag: "Automations", summary: "Preview the FAQ menu", scope: "read", body: [cardConfig, o("session"), o("input", "{ type: text, text } or { type: vote, label }", true), s("test_number")] },
  { method: "POST", path: "/v1/automations/commands/preview", tag: "Automations", summary: "Preview a command", scope: "read", body: [cardConfig, o("session"), S("text"), b("as_admin"), b("in_group")] },
  { method: "POST", path: "/v1/automations/invite-tracker/preview", tag: "Automations", summary: "Invite tracker messages with sample data", scope: "read", body: [cardConfig] },
  { method: "POST", path: "/v1/automations/scheduled-actions/preview", tag: "Automations", summary: "Next run times of scheduled actions", scope: "read", body: [cardConfig] },
  { method: "POST", path: "/v1/automations/giveaway/preview", tag: "Automations", summary: "Giveaway status, entries and messages", scope: "read", body: [cardConfig] },
  { method: "POST", path: "/v1/automations/engagement/preview", tag: "Automations", summary: "Quiz and poll next runs and sample post", scope: "read", body: [cardConfig, s("channel")] },
  { method: "POST", path: "/v1/automations/moderation/test", tag: "Automations", summary: "Would this text be removed (nothing deleted)", scope: "read", costsAi: true, body: [cardConfig, S("text")] },
  { method: "POST", path: "/v1/automations/moderation/status", tag: "Automations", summary: "Is the bot admin in each group, is AI available", scope: "read", body: [cardConfig] },
  { method: "POST", path: "/v1/automations/automod/test", tag: "Automations", summary: "Would automod act on this (nothing deleted)", scope: "read", body: [cardConfig, s("text"), s("type"), b("forwarded"), b("frequent"), i("times")] },
  { method: "POST", path: "/v1/automations/automod/status", tag: "Automations", summary: "Is the bot admin in each selected group", scope: "read", body: [cardConfig] },
  { method: "POST", path: "/v1/automations/scheduled-actions/send-now", tag: "Automations", summary: "Send a scheduled action now", scope: "write", sends: true, body: [cardConfig, S("item_id")] },
  { method: "POST", path: "/v1/automations/engagement/post-now", tag: "Automations", summary: "Post a quiz or poll now", scope: "write", sends: true, body: [cardConfig, S("id"), s("channel")] },
  { method: "POST", path: "/v1/automations/giveaway/end-now", tag: "Automations", summary: "Draw winners now and announce them", scope: "write", sends: true, body: [cardConfig, S("id")] },
  { method: "POST", path: "/v1/automations/giveaway/reroll", tag: "Automations", summary: "Pick one more winner and announce it", scope: "write", sends: true, body: [cardConfig, S("id")] },
  { method: "GET", path: "/v1/automations/invite-tracker/leaderboard", tag: "Automations", summary: "Invite leaderboard per group", scope: "read" },
  { method: "POST", path: "/v1/automations/invite-tracker/reset", tag: "Automations", summary: "Delete a group's invite counts", scope: "admin", deletes: true, body: [S("group_id")] },
  { method: "GET", path: "/v1/automations/commands/submissions", tag: "Automations", summary: "Data collected by command flows", scope: "read", query: [limit] },
  { method: "GET", path: "/v1/automations/faq/unanswered", tag: "Automations", summary: "Questions the FAQ could not match", scope: "read", query: [limit] },
  { method: "GET", path: "/v1/automations/drip/enrollments", tag: "Automations", summary: "Drip enrollments", scope: "read", query: [s("status"), limit] },
  { method: "POST", path: "/v1/automations/drip/enrollments/:id/stop", tag: "Automations", summary: "Stop one drip enrollment", scope: "write" },
  { method: "GET", path: "/v1/flows", tag: "Automations", summary: "Conditional flows", scope: "read" },
  { method: "GET", path: "/v1/flows/:id", tag: "Automations", summary: "One flow", scope: "read" },
  { method: "POST", path: "/v1/flows", tag: "Automations", summary: "Create a flow", scope: "write", body: [S("name"), s("description"), b("is_active"), a("trigger_keywords"), a("steps")] },
  { method: "PATCH", path: "/v1/flows/:id", tag: "Automations", summary: "Edit a flow", scope: "write", body: [s("name"), s("description"), b("is_active"), a("trigger_keywords"), a("steps")] },
  { method: "DELETE", path: "/v1/flows/:id", tag: "Automations", summary: "Delete a flow", scope: "admin", deletes: true },

  // Lists the automations fill
  { method: "GET", path: "/v1/leads", tag: "Automation lists", summary: "Leads", scope: "read", query: [s("status"), limit] },
  { method: "PATCH", path: "/v1/leads/:id", tag: "Automation lists", summary: "Set a lead's status", scope: "write", body: [S("status", "new, qualified, contacted, won or lost")] },
  { method: "GET", path: "/v1/bookings", tag: "Automation lists", summary: "Booking requests", scope: "read", query: [s("status"), limit] },
  { method: "PATCH", path: "/v1/bookings/:id", tag: "Automation lists", summary: "Set a booking's status", scope: "write", body: [S("status", "pending, confirmed or cancelled")] },
  { method: "GET", path: "/v1/tickets", tag: "Automation lists", summary: "Support tickets", scope: "read", query: [s("status"), limit] },
  { method: "PATCH", path: "/v1/tickets/:id", tag: "Automation lists", summary: "Set a ticket's status", scope: "write", body: [S("status", "open, in_progress, resolved or closed")] },
  { method: "GET", path: "/v1/feedback", tag: "Automation lists", summary: "Feedback requests", scope: "read", query: [s("status"), limit] },
  { method: "GET", path: "/v1/conversation-tags", tag: "Automation lists", summary: "Sentiment and intent tags", scope: "read", query: [s("sentiment"), s("intent"), limit] },

  // Webhook contacts
  { method: "GET", path: "/v1/webhook-contacts", tag: "Webhook contacts", summary: "List webhook contacts", scope: "read" },
  { method: "POST", path: "/v1/webhook-contacts", tag: "Webhook contacts", summary: "Add a webhook contact", scope: "write", body: [S("username"), S("contact_number")], notes: "A number already listed: 409." },
  { method: "PATCH", path: "/v1/webhook-contacts/:id", tag: "Webhook contacts", summary: "Edit or switch on/off", scope: "write", body: [s("username"), s("contact_number"), b("is_active")] },
  { method: "DELETE", path: "/v1/webhook-contacts/:id", tag: "Webhook contacts", summary: "Delete a webhook contact", scope: "admin", deletes: true },
  {
    method: "POST", path: "/api/whatsapp/incoming", tag: "Webhook contacts", summary: "Inbound webhook from a WhatsApp gateway", scope: null,
    body: [S("from", "Sender phone number"), S("text"), s("timestamp", "Unix seconds or ISO"), s("message_id")],
    notes: "Not under /v1. Auth: Authorization: Bearer <WEBHOOK_INCOMING_SECRET>. With no secret set it is open only in development. Only active webhook contacts trigger your outgoing webhook. Errors are { \"error\": \"<sentence>\" }.",
  },

  // Logs
  { method: "GET", path: "/v1/logs/sent", tag: "Logs", summary: "Every message the number sent, from any source (phone, dashboard, campaigns, API, automations)", scope: "read", query: [...page] },
  { method: "GET", path: "/v1/tools", tag: "Tools", summary: "List every MCP tool you can run over REST, with its level and the scope it needs", scope: "read", query: [s("group", "Only one group, e.g. groups, contacts, automations")] },
  { method: "POST", path: "/v1/tools/:name", tag: "Tools", summary: "Run one MCP tool by name; the JSON body is its arguments", scope: "read", notes: "The scope depends on the tool: read tools need read, create and edit tools need write, delete tools need admin. OAuth apps use /mcp instead. Logging the number out is not here (POST /v1/whatsapp/disconnect).", body: [], example: '{ "data": { } }' },
  { method: "GET", path: "/v1/logs/queue", tag: "Logs", summary: "Messages queued by the API, MCP or the assistant, with status and send time", scope: "read", query: [...page] },
  { method: "GET", path: "/v1/logs/sending", tag: "Logs", summary: "Campaign send log", scope: "read", query: [...page, s("campaign_id"), s("status")] },
  { method: "GET", path: "/v1/logs/auto-replies", tag: "Logs", summary: "Automation replies", scope: "read", query: [...page, s("type", "Reply type"), s("contact")] },
  { method: "GET", path: "/v1/logs/ai", tag: "Logs", summary: "AI interaction log", scope: "read", query: [...page, s("feature"), s("status", "success or error"), s("contact"), b("full", "Include the prompts")] },
  { method: "GET", path: "/v1/logs/ai-costs", tag: "Logs", summary: "AI cost summary", scope: "read" },
  { method: "GET", path: "/v1/logs/send-limits", tag: "Logs", summary: "API and campaign sends against their limits", scope: "read" },
  { method: "GET", path: "/v1/logs/mcp", tag: "Logs", summary: "Calls made by connected AI apps (argument names and sizes, never their text)", scope: "read", query: [...page, s("server"), s("tool"), s("status"), s("caller_kind"), s("client_id")] },

  // Connection and settings
  { method: "GET", path: "/v1/whatsapp/status", tag: "Connection", summary: "Session and connection state", scope: "read" },
  { method: "POST", path: "/v1/whatsapp/connect", tag: "Connection", summary: "Start the WhatsApp session", scope: "admin", example: `{ "started": true, "status": "initializing" }` },
  { method: "POST", path: "/v1/whatsapp/disconnect", tag: "Connection", summary: "Log out the WhatsApp session", scope: "admin", body: [b("forget", "Delete the saved login: dashboard only, 403 from the API")] },
  { method: "POST", path: "/v1/qr/ticket", tag: "Connection", summary: "A one-time, 60-second ticket for the QR stream", scope: "read", example: `{ "ticket": "...", "expires_in": 60 }` },
  { method: "GET", path: "/v1/qr/stream", tag: "Connection", summary: "QR codes as Server-Sent Events", scope: "read", query: [s("ticket", "From POST /v1/qr/ticket, for a browser EventSource")] },
  { method: "GET", path: "/v1/qr/status", tag: "Connection", summary: "Is a QR waiting, is the session ready", scope: "read", query: [s("ticket")], example: `{ "hasQR": false, "authenticated": true }` },
  { method: "GET", path: "/v1/settings/whatsapp", tag: "Connection", summary: "Send limits, breaks and cooldowns", scope: "read" },
  { method: "PUT", path: "/v1/settings/whatsapp", tag: "Connection", summary: "Save send limits, breaks and cooldowns", scope: "admin", body: [o("campaign"), o("api")] },
  { method: "GET", path: "/v1/settings/log-groups", tag: "Connection", summary: "Campaign-log and API-log groups", scope: "read" },
  { method: "PUT", path: "/v1/settings/log-groups", tag: "Connection", summary: "Save the log groups", scope: "admin", body: [a("campaign_logs"), a("api_logs")] },
  { method: "GET", path: "/v1/settings/system", tag: "Connection", summary: "Company name and branding", scope: "read" },
  { method: "GET", path: "/v1/settings/ai", tag: "Connection", summary: "AI configured or not, models, key hint (never a key)", scope: "read" },
]

/** "/v1/audience/:id" -> "/v1/audience/{id}" */
export const openApiPath = (path: string): string => path.replace(/:([A-Za-z_]+)/g, "{$1}")

export const routeKey = (r: Pick<RouteDoc, "method" | "path">): string => `${r.method} ${r.path}`
