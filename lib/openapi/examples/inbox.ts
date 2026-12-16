import type { ExampleMap } from "./types"

// Inbox examples. Every error is { error: "<code>", message: "<plain words>" }.
// The GET routes and the POST actions also return slightly different conversation and message columns.

const j = (v: unknown) => JSON.stringify(v, null, 2)

const CONV_ID = "3f6c1b2a-8d4e-4f7a-9c21-5b0e7d9a4c13"
const CONV2_ID = "a81d4e6f-2c7b-4e90-b5a3-7f1c9e2d0b48"
const MSG_ID = "7b2e9c41-5a6d-4f83-a1c0-2e8d6f4b9a17"
const MSG2_ID = "e5a1c7d3-9b24-4e6f-8a0b-1c3d5e7f9a21"
const CHAT = "919800000001@c.us"
const OUT_WA = "true_919800000001@c.us_3EB0A1B2C3D4E5F60718"
const IN_WA = "false_919800000001@c.us_3A9F8E7D6C5B4A392817"

// conversation as the GET routes return it
const convRead = {
  id: CONV_ID,
  channel: "web",
  chat_id: CHAT,
  phone: "919800000001",
  name: "Priya Sharma",
  push_name: "Priya",
  custom_name: null,
  last_message_text: "Can you share the price list?",
  last_message_at: "2026-12-15T09:42:10.000Z",
  last_message_direction: "in",
  last_message_status: "received",
  last_message_sender: null,
  unread_count: 2,
  status: "open",
  labels: ["Leads"],
  blocked: false,
  avatar_url: "/files/whatsapp-media/inbox/2026-12-14/avatar-919800000001-9c2f4a7e1b3d5f60.jpg",
  about: "Available",
  is_business: false,
  pinned: false,
  archived: false,
  muted_until: null,
  is_group: false,
  participants_count: null,
  group_description: null,
  is_self: false,
  favorite: false,
  created_at: "2026-11-02T08:15:33.000Z",
  updated_at: "2026-12-15T09:42:10.000Z",
}

// conversation as the POST actions return it
const conv = (over: Record<string, unknown> = {}) => ({
  id: CONV_ID,
  channel: "web",
  chat_id: CHAT,
  phone: "919800000001",
  name: "Priya Sharma",
  push_name: "Priya",
  custom_name: null,
  last_message_text: "Can you share the price list?",
  last_message_at: "2026-12-15T09:42:10.000Z",
  last_message_direction: "in",
  unread_count: 0,
  status: "open",
  labels: ["Leads"],
  blocked: false,
  avatar_url: "/files/whatsapp-media/inbox/2026-12-14/avatar-919800000001-9c2f4a7e1b3d5f60.jpg",
  avatar_source: null,
  avatar_checked_at: "2026-12-15T09:00:00.000Z",
  about: "Available",
  about_set_at: "2026-08-20T10:00:00.000Z",
  is_business: false,
  business_profile: null,
  pinned: false,
  archived: false,
  muted_until: null,
  is_group: false,
  participants_count: null,
  group_description: null,
  is_self: false,
  favorite: false,
  last_message_status: "received",
  last_message_sender: null,
  ...over,
})

// message as the GET routes return it
const msgRead = (over: Record<string, unknown> = {}) => ({
  id: MSG_ID,
  conversation_id: CONV_ID,
  chat_id: CHAT,
  direction: "in",
  type: "text",
  body: "Can you share the price list?",
  media_url: null,
  media_mime: null,
  media_name: null,
  media_size: null,
  is_voice: false,
  status: "received",
  wa_message_id: IN_WA,
  sender_name: "Priya",
  sender_id: null,
  error: null,
  quoted_wa_id: null,
  quoted_body: null,
  quoted_type: null,
  quoted_from_me: null,
  reactions: {},
  edited_at: null,
  starred: false,
  deleted_at: null,
  created_at: "2026-12-15T09:42:10.000Z",
  ...over,
})

// message as the POST actions return it (our own sent text by default)
const msg = (over: Record<string, unknown> = {}) => ({
  id: MSG2_ID,
  conversation_id: CONV_ID,
  channel: "web",
  chat_id: CHAT,
  direction: "out",
  type: "text",
  body: "Sure, sending it now.",
  media_url: null,
  media_mime: null,
  status: "sent",
  wa_message_id: OUT_WA,
  client_ref: "web-1765791800123",
  sender_name: null,
  sender_id: null,
  error: null,
  media_name: null,
  media_size: null,
  is_voice: false,
  quoted_wa_id: null,
  quoted_body: null,
  quoted_type: null,
  quoted_from_me: null,
  reactions: {},
  edited_at: null,
  starred: false,
  deleted_at: null,
  created_at: "2026-12-15T09:43:20.000Z",
  ...over,
})

const coded = (error: string, message: string) => j({ error, message })

const NOT_CONNECTED = { status: 503, when: "WhatsApp is not connected.", body: coded("not_ready", "WhatsApp is not connected") }
const CONV_404 = { status: 404, when: "No conversation has that id.", body: coded("not_found", "Conversation not found") }
const MSG_404 = { status: 404, when: "No stored message has that id, or it has no WhatsApp id.", body: coded("not_found", "Message not found") }
const GONE = { status: 410, when: "WhatsApp no longer has the message.", body: coded("gone", "WhatsApp no longer has this message") }
const BLOCKED = { status: 409, when: "The contact is blocked.", body: coded("conflict", "This contact is blocked. Unblock to send.") }
const REFUSED = { status: 502, when: "WhatsApp refused or failed the action. The details are in the server log.", body: coded("upstream_error", "WhatsApp did not accept the request. Try again in a moment.") }

export const EXAMPLES: ExampleMap = {
  "GET /v1/inbox/conversations": {
    query: "unread=true&status=open&limit=20",
    responses: [
      { status: 200, when: "The conversations, newest activity first.", body: j({ conversations: [convRead], total: 1, limit: 20, offset: 0 }) },
      { status: 400, when: "A true/false or number filter has a value that is not one.", body: coded("invalid_input", "unread has an invalid value") },
      { status: 400, when: "status is not open or closed.", body: coded("invalid_input", "status must be open or closed") },
      { status: 400, when: "limit is outside 1 to 500.", body: coded("invalid_input", "limit must be a whole number from 1 to 500") },
    ],
  },

  "GET /v1/inbox/conversations/:id": {
    params: { id: CONV_ID },
    responses: [
      { status: 200, when: "The conversation.", body: j(convRead) },
      { status: 404, when: "No conversation has that row id or chat id.", body: coded("not_found", `No conversation with id ${CONV_ID}`) },
    ],
  },

  "GET /v1/inbox/conversations/:id/messages": {
    params: { id: CONV_ID },
    query: "limit=2",
    responses: [
      {
        status: 200,
        when: "The newest messages, oldest first. Pass next_before as before to page back.",
        body: j({
          conversation_id: CONV_ID,
          messages: [
            msgRead({ id: "1d4f7a2c-6e8b-4c19-a3d5-0f2e4b6c8a91", body: "Hi, is the course still open?", wa_message_id: "false_919800000001@c.us_3A1B2C3D4E5F60718293", created_at: "2026-12-15T09:40:02.000Z" }),
            msgRead(),
          ],
          next_before: "1d4f7a2c-6e8b-4c19-a3d5-0f2e4b6c8a91",
          next_after: null,
        }),
      },
      { status: 400, when: "limit is not a whole number.", body: coded("invalid_input", "limit must be a whole number") },
      { status: 400, when: "limit is outside 1 to 200.", body: coded("invalid_input", "limit must be a whole number from 1 to 200") },
      { status: 400, when: "Both before and after were given.", body: coded("invalid_input", "Use before or after, not both") },
      { status: 400, when: "The cursor is a malformed ISO time.", body: coded("invalid_input", "before/after must be a message id or an ISO time") },
      { status: 404, when: "No conversation has that id.", body: coded("not_found", `No conversation with id ${CONV_ID}`) },
      { status: 404, when: "The cursor message is not in this conversation.", body: coded("not_found", `No message ${MSG_ID} in this conversation`) },
    ],
  },

  "GET /v1/inbox/messages/search": {
    query: "q=price&kind=text&limit=20",
    responses: [
      {
        status: 200,
        when: "Matching messages, newest first, each with its chat.",
        body: j({
          messages: [
            { ...msgRead(), conversation: { id: CONV_ID, chat_id: CHAT, name: "Priya Sharma", is_group: false } },
          ],
        }),
      },
      { status: 400, when: "kind is not text, media or starred.", body: coded("invalid_input", "kind must be text, media or starred") },
      { status: 400, when: "A text search without q of 2 or more characters.", body: coded("invalid_input", "q (at least 2 characters) is required to search text") },
      { status: 400, when: "limit is not a whole number.", body: coded("invalid_input", "limit must be a whole number") },
      { status: 404, when: "conversation_id matches no conversation.", body: coded("not_found", `No conversation with id ${CONV_ID}`) },
    ],
  },

  "POST /v1/inbox/send": {
    request: j({ conversation_id: CONV_ID, text: "Sure, sending it now.", client_ref: "web-1765791800123", reply_to: MSG_ID }),
    responses: [
      {
        status: 200,
        when: "Sent on WhatsApp and stored.",
        body: j({
          message: msg({ quoted_wa_id: IN_WA, quoted_body: "Can you share the price list?", quoted_type: "text", quoted_from_me: false }),
          wa_message_id: OUT_WA,
        }),
      },
      { status: 400, when: "conversation_id or text is missing.", body: coded("invalid_input", "conversation_id and text are required") },
      CONV_404,
      BLOCKED,
      NOT_CONNECTED,
      REFUSED,
    ],
  },

  "POST /v1/inbox/media": {
    responses: [
      {
        status: 200,
        when: "The file is stored and sent on WhatsApp.",
        body: j({
          message: msg({
            type: "image",
            body: "Here is the price list",
            media_url: "/files/whatsapp-media/inbox/2026-12-15/919800000001-1765791900000-4f2a9c1e7b3d5a60.jpg",
            media_mime: "image/jpeg",
            media_name: "price-list.jpg",
            media_size: 284512,
          }),
          wa_message_id: OUT_WA,
        }),
      },
      { status: 400, when: "file or conversation_id is missing.", body: coded("invalid_input", "file and conversation_id are required") },
      { status: 400, when: "sticker=1 with a file that is not a picture.", body: coded("invalid_input", "A sticker is made from a picture") },
      { status: 413, when: "The file is over WhatsApp's size for its type (image 5 MB, video and audio 16 MB, document 100 MB).", body: coded("payload_too_large", "image files can be at most 5 MB on WhatsApp") },
      CONV_404,
      BLOCKED,
      NOT_CONNECTED,
      REFUSED,
    ],
  },

  "POST /v1/inbox/compose": {
    request: j({ conversation_id: CONV_ID, kind: "poll", question: "Which batch suits you?", options: ["Morning", "Evening"], multiple: false, client_ref: "web-1765792000456" }),
    responses: [
      {
        status: 200,
        when: "Sent on WhatsApp and stored as a text copy.",
        body: j({ message: msg({ body: "📊 Which batch suits you?\n○ Morning\n○ Evening", client_ref: "web-1765792000456" }) }),
      },
      { status: 400, when: "A poll without a question or with fewer than 2, more than 12 or repeated options.", body: coded("invalid_input", "A poll needs a question and 2 to 12 different options") },
      { status: 400, when: "contact: contact_conversation_id is missing or is a group.", body: coded("invalid_input", "Pick a contact to share") },
      { status: 400, when: "event: name or a valid start is missing.", body: coded("invalid_input", "An event needs a name and a start time") },
      { status: 400, when: "event: end is not after start.", body: coded("invalid_input", "The end must be after the start") },
      { status: 400, when: "kind is not contact, poll or event.", body: coded("invalid_input", "Unknown kind") },
      CONV_404,
      BLOCKED,
      NOT_CONNECTED,
      REFUSED,
    ],
  },

  "POST /v1/inbox/react": {
    request: j({ message_id: MSG_ID, emoji: "👍" }),
    responses: [
      { status: 200, when: "The reaction is on WhatsApp and stored under \"me\".", body: j({ message: msg({ id: MSG_ID, direction: "in", body: "Can you share the price list?", status: "received", wa_message_id: IN_WA, client_ref: null, sender_name: "Priya", reactions: { me: "👍" }, created_at: "2026-12-15T09:42:10.000Z" }) }) },
      { status: 400, when: "emoji is missing (send \"\" to remove).", body: coded("invalid_input", "emoji is required") },
      MSG_404,
      NOT_CONNECTED,
      GONE,
    ],
  },

  "POST /v1/inbox/edit": {
    request: j({ message_id: MSG2_ID, text: "Sure, sending it in a minute." }),
    responses: [
      { status: 200, when: "Edited on WhatsApp and stored.", body: j({ message: msg({ body: "Sure, sending it in a minute.", edited_at: "2026-12-15T09:45:02.000Z" }) }) },
      { status: 400, when: "text is missing.", body: coded("invalid_input", "text is required") },
      { status: 400, when: "The message is not your own text message.", body: coded("invalid_input", "Only your own text messages can be edited") },
      { status: 400, when: "More than 15 minutes since it was sent.", body: coded("invalid_input", "WhatsApp only allows editing for 15 minutes after sending") },
      MSG_404,
      NOT_CONNECTED,
      GONE,
    ],
  },

  "POST /v1/inbox/forward": {
    request: j({ message_id: MSG2_ID, conversation_id: CONV2_ID }),
    responses: [
      { status: 200, when: "Forwarded on WhatsApp.", body: j({ ok: true }) },
      { status: 404, when: "The target conversation does not exist.", body: coded("not_found", "Conversation not found") },
      { status: 409, when: "The target contact is blocked.", body: coded("conflict", "That contact is blocked") },
      MSG_404,
      NOT_CONNECTED,
      GONE,
    ],
  },

  "POST /v1/inbox/delete": {
    request: j({ message_id: MSG2_ID, everyone: true }),
    responses: [
      { status: 200, when: "everyone: true. Deleted on WhatsApp; the row stays as a deleted message.", body: j({ message: msg({ body: null, deleted_at: "2026-12-15T09:46:30.000Z" }) }) },
      { status: 200, when: "everyone false or left out. Removed here only.", body: j({ removed: MSG2_ID }) },
      { status: 400, when: "everyone: true on a message you did not send.", body: coded("invalid_input", "Only your own messages can be deleted for everyone") },
      MSG_404,
      { status: 503, when: "everyone: true and WhatsApp is not connected.", body: coded("not_ready", "WhatsApp is not connected") },
      { status: 410, when: "everyone: true and WhatsApp no longer has the message.", body: coded("gone", "WhatsApp no longer has this message") },
    ],
  },

  "POST /v1/inbox/read": {
    request: j({ conversation_id: CONV_ID }),
    responses: [
      { status: 200, when: "Unread count is 0; read receipts go out when WhatsApp is connected.", body: j({ conversation: conv() }) },
      { status: 400, when: "conversation_id is missing.", body: coded("invalid_input", "conversation_id is required") },
      CONV_404,
    ],
  },

  "POST /v1/inbox/star": {
    request: j({ message_id: MSG2_ID, starred: true }),
    responses: [
      { status: 200, when: "Starred on WhatsApp and stored.", body: j({ message: msg({ starred: true }) }) },
      MSG_404,
      NOT_CONNECTED,
      GONE,
    ],
  },

  "POST /v1/inbox/typing": {
    request: j({ conversation_id: CONV_ID }),
    responses: [
      { status: 200, when: "Always. Nothing shows when the conversation is unknown or WhatsApp is not connected.", body: j({ ok: true }) },
    ],
  },

  "POST /v1/inbox/info": {
    request: j({ message_id: MSG2_ID }),
    responses: [
      { status: 200, when: "Receipt times; null where it has not happened yet.", body: j({ sent_at: "2026-12-15T09:43:20.000Z", delivered_at: "2026-12-15T09:43:22.000Z", read_at: "2026-12-15T09:44:05.000Z", played_at: null }) },
      MSG_404,
      NOT_CONNECTED,
      GONE,
    ],
  },

  "POST /v1/inbox/start": {
    request: j({ phone: "+91 98000 00002", name: "Rahul Verma" }),
    responses: [
      {
        status: 200,
        when: "The conversation, found or new. Nothing is sent.",
        body: j({
          conversation: conv({
            id: CONV2_ID, chat_id: "919800000002@c.us", phone: "919800000002", name: null, push_name: null, custom_name: "Rahul Verma",
            last_message_text: null, last_message_at: null, last_message_direction: null, labels: [], avatar_url: null, avatar_checked_at: null,
            about: null, about_set_at: null, last_message_status: null,
          }),
        }),
      },
      { status: 400, when: "phone does not have 8 to 20 digits.", body: coded("invalid_input", "a valid phone is required (8 to 20 digits, with country code)") },
      { status: 400, when: "chat_id is not digits@c.us or digits@lid.", body: coded("invalid_input", "a valid chat_id is required (digits@c.us or digits@lid)") },
    ],
  },

  "POST /v1/inbox/update": {
    request: j({ conversation_id: CONV_ID, name: "Priya Sharma (Pune)", status: "closed", labels: ["Leads", "Paid"] }),
    responses: [
      { status: 200, when: "The conversation after the change. Nothing is sent.", body: j({ conversation: conv({ custom_name: "Priya Sharma (Pune)", status: "closed", labels: ["Leads", "Paid"] }) }) },
      { status: 400, when: "conversation_id is missing.", body: coded("invalid_input", "conversation_id is required") },
      { status: 400, when: "None of name, status or labels was given.", body: coded("invalid_input", "Nothing to update: give name, status or labels") },
      { status: 404, when: "No conversation has that id.", body: coded("not_found", `No conversation with id ${CONV_ID}`) },
    ],
  },

  "POST /v1/inbox/chat": {
    request: j({ conversation_id: CONV_ID, action: "mute", hours: 8 }),
    responses: [
      { status: 200, when: "Done on WhatsApp; the conversation after the change.", body: j({ conversation: conv({ muted_until: "2026-12-15T17:50:00.000Z" }) }) },
      { status: 200, when: "action clear: every message is gone.", body: j({ conversation: conv({ last_message_text: null }), cleared: true }) },
      { status: 200, when: "action delete: the chat is gone.", body: j({ deleted: CONV_ID }) },
      { status: 400, when: "action leave on a chat that is not a group.", body: coded("invalid_input", "Only a group can be left") },
      { status: 400, when: "action is not one of the listed ones.", body: coded("invalid_input", "Unknown action") },
      { status: 403, when: "clear, delete or leave without the admin scope.", body: coded("insufficient_scope", "\"delete\" needs the \"admin\" scope.") },
      CONV_404,
      NOT_CONNECTED,
    ],
  },

  "POST /v1/inbox/block": {
    request: j({ conversation_id: CONV_ID, blocked: true }),
    responses: [
      { status: 200, when: "Blocked on WhatsApp and marked here.", body: j({ conversation: conv({ blocked: true }) }) },
      { status: 400, when: "conversation_id or a true/false blocked is missing.", body: coded("invalid_input", "conversation_id and blocked (boolean) are required") },
      CONV_404,
      NOT_CONNECTED,
    ],
  },

  "POST /v1/inbox/contact": {
    request: j({ conversation_id: CONV_ID, force: true }),
    responses: [
      { status: 200, when: "The conversation with the latest name and photo (unchanged when WhatsApp is not connected).", body: j({ conversation: conv({ avatar_checked_at: "2026-12-15T09:50:00.000Z" }) }) },
      CONV_404,
    ],
  },

  "POST /v1/inbox/senders": {
    request: j({ ids: ["919800000003@c.us", "184467440737095@lid"] }),
    responses: [
      {
        status: 200,
        when: "One entry per id. Ids not ending in @c.us or @lid are skipped.",
        body: j({
          senders: {
            "919800000003@c.us": { name: "Anita Desai", phone: "919800000003", avatar_url: "/files/whatsapp-media/inbox/2026-12-10/avatar-919800000003-1a2b3c4d5e6f7a80.jpg" },
            "184467440737095@lid": { name: "~Karan", phone: "919800000004", avatar_url: null },
          },
        }),
      },
    ],
  },

  "POST /v1/inbox/person": {
    request: j({ id: "919800000004@c.us" }),
    responses: [
      {
        status: 200,
        when: "No chat with them yet: their profile, read live from WhatsApp.",
        body: j({
          person: {
            chat_id: "184467440737095@lid",
            name: null,
            push_name: "Karan",
            phone: "919800000004",
            avatar_url: null,
            about: "Hey there! I am using WhatsApp.",
            about_set_at: "2026-05-01T12:00:00.000Z",
            is_business: false,
            business_profile: null,
            is_self: false,
            common_groups: [{ id: "120363000000000001@g.us", name: "Spring Batch 2026", participants: 48 }],
          },
        }),
      },
      { status: 200, when: "You already have a chat with them: its id.", body: j({ conversation_id: CONV2_ID }) },
      { status: 400, when: "id is not digits@c.us or digits@lid.", body: coded("invalid_input", "a valid id is required") },
    ],
  },

  "POST /v1/inbox/profile": {
    request: j({ conversation_id: CONV_ID }),
    responses: [
      { status: 200, when: "A contact: the groups you share (empty when WhatsApp is not connected).", body: j({ common_groups: [{ id: "120363000000000001@g.us", name: "Spring Batch 2026", participants: 48 }] }) },
      {
        status: 200,
        when: "A group: its members as well.",
        body: j({
          common_groups: [],
          members: [
            { id: "919800000009@c.us", name: "You", admin: true },
            { id: "919800000001@c.us", name: "Priya Sharma", admin: false },
          ],
          members_total: 2,
        }),
      },
      CONV_404,
    ],
  },

  "POST /v1/inbox/sync": {
    responses: [
      { status: 200, when: "Chats imported. Files, names and photos follow in the background.", body: j({ synced: 42, total: 42, media_pending: 6 }) },
      NOT_CONNECTED,
    ],
  },

  "POST /v1/inbox/history": {
    request: j({ conversation_id: CONV_ID, limit: 200 }),
    responses: [
      { status: 200, when: "Older messages loaded. `more` is false once the chat's first message is in. Files follow in the background.", body: j({ fetched: 100, more: true }) },
      CONV_404,
      NOT_CONNECTED,
    ],
  },
}
