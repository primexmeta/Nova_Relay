import type { ExampleMap } from "./types"

// Examples for the "Automation lists", "Logs" and "Connection" routes.
// Shapes follow server/routes/src/{automationListRoutes,logRoutes,whatsappConnectionRoutes,qrRoutes,settingsRoutes}.ts.

const limitError = {
  status: 400,
  when: "limit is not a whole number from 1 to 500.",
  body: `{
  "error": "invalid_input",
  "message": "limit must be a whole number from 1 to 500"
}`,
}

const statusRequired = {
  status: 400,
  when: "The body has no status.",
  body: `{
  "error": "invalid_input",
  "message": "status is required"
}`,
}

const pagingError = {
  status: 400,
  when: "page or page_size is not a whole number.",
  body: `{
  "error": "invalid_input",
  "message": "page and page_size must be whole numbers"
}`,
}

const pageSizeError = {
  status: 400,
  when: "page_size is outside 1-200 (or page is below 1).",
  body: `{
  "error": "invalid_input",
  "message": "page_size must be 1-200"
}`,
}

const badTicket = {
  status: 401,
  when: "The ticket is wrong, already used or older than 60 seconds.",
  body: `{
  "error": "invalid_token",
  "message": "The stream ticket is invalid, used or expired. Ask for a new one."
}`,
}

export const EXAMPLES: ExampleMap = {
  // ─── Automation lists ──────────────────────────────────────────────────────

  "GET /v1/leads": {
    query: "status=new&limit=20",
    responses: [
      {
        status: 200,
        when: "The leads, most recently updated first.",
        body: `[
  {
    "id": "3f6c1a2e-8b4d-4e7a-9c15-2d0b7e4a6f81",
    "chat_id": "919800000001@c.us",
    "contact_name": "Priya Sharma",
    "name": "Priya Sharma",
    "email": "priya.sharma@example.com",
    "company": "Sharma Interiors",
    "need": "Bulk WhatsApp updates for 2,000 customers",
    "status": "new",
    "last_excerpt": "Can you send me the pricing for the business plan?",
    "followup_sent_at": null,
    "created_at": "2026-03-04T09:12:41.208Z",
    "updated_at": "2026-03-04T09:15:03.517Z"
  }
]`,
      },
      {
        status: 400,
        when: "status is not one of the lead statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: new, qualified, contacted, won, lost"
}`,
      },
      limitError,
    ],
  },

  "PATCH /v1/leads/:id": {
    params: { id: "3f6c1a2e-8b4d-4e7a-9c15-2d0b7e4a6f81" },
    request: `{
  "status": "qualified"
}`,
    responses: [
      {
        status: 200,
        when: "The status was saved.",
        body: `{
  "id": "3f6c1a2e-8b4d-4e7a-9c15-2d0b7e4a6f81",
  "status": "qualified"
}`,
      },
      statusRequired,
      {
        status: 400,
        when: "status is not one of the lead statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: new, qualified, contacted, won, lost"
}`,
      },
      {
        status: 404,
        when: "No lead has this id.",
        body: `{
  "error": "not_found",
  "message": "No lead with id 3f6c1a2e-8b4d-4e7a-9c15-2d0b7e4a6f81"
}`,
      },
    ],
  },

  "GET /v1/bookings": {
    query: "status=pending&limit=20",
    responses: [
      {
        status: 200,
        when: "The booking requests, newest first.",
        body: `[
  {
    "id": "b71e0c94-2f3a-4d8e-a6b2-91c4f05d3e27",
    "chat_id": "919800000002@c.us",
    "contact_name": "Rahul Verma",
    "name": "Rahul Verma",
    "preferred_date": "2026-03-12",
    "preferred_time": "11:30",
    "reason": "Product demo for the sales team",
    "status": "pending",
    "created_at": "2026-03-05T14:02:19.044Z",
    "updated_at": "2026-03-05T14:02:19.044Z"
  }
]`,
      },
      {
        status: 400,
        when: "status is not one of the booking statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: pending, confirmed, cancelled"
}`,
      },
      limitError,
    ],
  },

  "PATCH /v1/bookings/:id": {
    params: { id: "b71e0c94-2f3a-4d8e-a6b2-91c4f05d3e27" },
    request: `{
  "status": "confirmed"
}`,
    responses: [
      {
        status: 200,
        when: "The status was saved.",
        body: `{
  "id": "b71e0c94-2f3a-4d8e-a6b2-91c4f05d3e27",
  "status": "confirmed"
}`,
      },
      statusRequired,
      {
        status: 400,
        when: "status is not one of the booking statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: pending, confirmed, cancelled"
}`,
      },
      {
        status: 404,
        when: "No booking request has this id.",
        body: `{
  "error": "not_found",
  "message": "No booking request with id b71e0c94-2f3a-4d8e-a6b2-91c4f05d3e27"
}`,
      },
    ],
  },

  "GET /v1/tickets": {
    query: "status=open&limit=20",
    responses: [
      {
        status: 200,
        when: "The support tickets, newest first.",
        body: `[
  {
    "id": "5d2a9e13-7c46-4b0f-8e21-a3f6c9d47b10",
    "ref": "TKT-1042",
    "chat_id": "919800000003@c.us",
    "contact_name": "Anjali Mehta",
    "issue_summary": "Order arrived with a damaged box",
    "order_reference": "ORD-58213",
    "status": "open",
    "created_at": "2026-03-06T08:41:57.630Z",
    "updated_at": "2026-03-06T08:41:57.630Z"
  }
]`,
      },
      {
        status: 400,
        when: "status is not one of the ticket statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: open, in_progress, resolved, closed"
}`,
      },
      limitError,
    ],
  },

  "PATCH /v1/tickets/:id": {
    params: { id: "5d2a9e13-7c46-4b0f-8e21-a3f6c9d47b10" },
    request: `{
  "status": "resolved"
}`,
    responses: [
      {
        status: 200,
        when: "The status was saved.",
        body: `{
  "id": "5d2a9e13-7c46-4b0f-8e21-a3f6c9d47b10",
  "status": "resolved"
}`,
      },
      statusRequired,
      {
        status: 400,
        when: "status is not one of the ticket statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: open, in_progress, resolved, closed"
}`,
      },
      {
        status: 404,
        when: "No support ticket has this id.",
        body: `{
  "error": "not_found",
  "message": "No support ticket with id 5d2a9e13-7c46-4b0f-8e21-a3f6c9d47b10"
}`,
      },
    ],
  },

  "GET /v1/feedback": {
    query: "status=responded&limit=20",
    responses: [
      {
        status: 200,
        when: "The feedback requests, newest first.",
        body: `[
  {
    "id": "e4b8f172-0d39-4c6a-b5e1-7a2c94f60d38",
    "chat_id": "919800000003@c.us",
    "contact_name": "Anjali Mehta",
    "source_type": "ticket",
    "source_id": "5d2a9e13-7c46-4b0f-8e21-a3f6c9d47b10",
    "rating": 5,
    "comment": "Quick replacement, thank you!",
    "status": "responded",
    "created_at": "2026-03-07T10:20:04.912Z",
    "responded_at": "2026-03-07T10:34:48.275Z"
  }
]`,
      },
      {
        status: 400,
        when: "status is not one of the feedback statuses.",
        body: `{
  "error": "invalid_input",
  "message": "status must be one of: pending, responded, skipped"
}`,
      },
      limitError,
    ],
  },

  "GET /v1/conversation-tags": {
    query: "sentiment=negative&intent=complaint&limit=20",
    responses: [
      {
        status: 200,
        when: "The tagged chats, most recently updated first.",
        body: `[
  {
    "id": "9a1f3c07-6e2b-48d5-b0c4-e15d7a28f936",
    "chat_id": "919800000004@c.us",
    "contact_name": "Vikram Singh",
    "sentiment": "negative",
    "intent": "complaint",
    "last_message": "I was charged twice for the same order.",
    "message_count": 7,
    "created_at": "2026-03-08T16:05:11.381Z",
    "updated_at": "2026-03-08T16:22:40.759Z"
  }
]`,
      },
      {
        status: 400,
        when: "sentiment is not positive, neutral or negative.",
        body: `{
  "error": "invalid_input",
  "message": "sentiment must be one of: positive, neutral, negative"
}`,
      },
      {
        status: 400,
        when: "intent is not sales, support, complaint or other.",
        body: `{
  "error": "invalid_input",
  "message": "intent must be one of: sales, support, complaint, other"
}`,
      },
      limitError,
    ],
  },

  // ─── Logs ──────────────────────────────────────────────────────────────────

  "GET /v1/logs/sent": {
    query: "page=1&page_size=50",
    responses: [
      {
        status: 200,
        when: "One page of everything the number sent (phone, dashboard, campaigns, API, automations), newest first.",
        body: `{
  "rows": [
    {
      "id": "b81c2e4a-7d39-4f5e-a6c1-2e9f0d3b5a71",
      "conversation_id": "5e2a8c1f-3b7d-4e9a-b0c4-6d1f2a3e5b79",
      "chat_id": "919800000001@c.us",
      "type": "text",
      "body": "Your order is ready for pickup.",
      "media_name": null,
      "status": "read",
      "error": null,
      "wa_message_id": "true_919800000001@c.us_3EB0A1B2C3D4E5F6",
      "client_ref": null,
      "created_at": "2026-03-09T08:15:02.410Z",
      "contact": { "name": "Riya Sharma", "phone_number": "+919800000001" },
      "campaign": null,
      "source": "other",
      "preview": "Your order is ready for pickup."
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  "GET /v1/logs/queue": {
    query: "page=1&page_size=50",
    responses: [
      {
        status: 200,
        when: "One page of messages the API, MCP or the assistant queued, newest first.",
        body: `{
  "rows": [
    {
      "id": "c4f1a7e2-9b35-4d68-8e0a-1f2b3c4d5e6f",
      "to_number": "919800000002",
      "message_body": "Hi Arjun, your table for 4 is booked for 8 pm.",
      "media_url": null,
      "status": "pending",
      "execution_time": "2026-03-09T14:30:00.000Z",
      "created_at": "2026-03-09T09:02:11.087Z",
      "updated_at": "2026-03-09T09:02:11.087Z",
      "contact": { "name": "+919800000002", "phone_number": "" }
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  "GET /v1/tools": {
    query: "group=groups",
    responses: [
      {
        status: 200,
        when: "The tools you can run over POST /v1/tools/{name}.",
        body: `{
  "tools": [
    {
      "name": "wa_create_group",
      "title": "Create group",
      "group": "groups",
      "level": "create",
      "scope": "write",
      "summary": "Create a WhatsApp group with a title and the first members."
    }
  ],
  "total": 1
}`,
      },
    ],
  },

  "POST /v1/tools/:name": {
    params: { name: "wa_get_chat_labels" },
    request: `{
  "chatId": "919800000001@c.us"
}`,
    responses: [
      {
        status: 200,
        when: "The tool ran. data is the tool's answer, the same JSON MCP returns.",
        body: `{
  "data": [{ "id": "3", "name": "New customer", "hexColor": "#25D366" }]
}`,
      },
      {
        status: 400,
        when: "The arguments do not match the tool's input, or the tool failed (WhatsApp not connected, chat not found).",
        body: `{
  "error": "tool_error",
  "message": "WhatsApp is not connected"
}`,
      },
      {
        status: 403,
        when: "The tool needs a scope this key does not have (create and edit need write, delete needs admin), or the caller is an OAuth app.",
        body: `{
  "error": "forbidden",
  "message": "Delete template needs the admin scope"
}`,
      },
      {
        status: 404,
        when: "No tool has that name.",
        body: `{
  "error": "not_found",
  "message": "No tool wa_nope. GET /v1/tools lists them."
}`,
      },
    ],
  },

  "GET /v1/logs/sending": {
    query: "page=1&page_size=50&campaign_id=c2d4e6f8-1a3b-4c5d-8e7f-90a1b2c3d4e5&status=failed",
    responses: [
      {
        status: 200,
        when: "One page of campaign messages, newest first, with the campaign name and the contact.",
        body: `{
  "rows": [
    {
      "id": "41e7a9c2-5b83-4f16-9d0a-c8e2b6f13a75",
      "status": "failed",
      "sent_at": null,
      "delivered_at": null,
      "read_at": null,
      "error_message": "The number is not on WhatsApp",
      "message_id": null,
      "created_at": "2026-03-09T07:30:00.112Z",
      "campaign_id": "c2d4e6f8-1a3b-4c5d-8e7f-90a1b2c3d4e5",
      "contact_id": "7b3e9f21-4c6a-4d8b-a2e5-0f1c3d5e7a92",
      "campaign": {
        "id": "c2d4e6f8-1a3b-4c5d-8e7f-90a1b2c3d4e5",
        "name": "Holi sale 2026"
      },
      "contact": {
        "id": "7b3e9f21-4c6a-4d8b-a2e5-0f1c3d5e7a92",
        "phone_number": "919800000005",
        "name": "Neha Gupta"
      }
    }
  ],
  "total": 3,
  "page": 1,
  "page_size": 50
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  "GET /v1/logs/auto-replies": {
    query: "page=1&page_size=50&type=faq&contact=919800000001@c.us",
    responses: [
      {
        status: 200,
        when: "One page of automatic replies, newest first.",
        body: `{
  "rows": [
    {
      "id": "d06b5e38-9a17-4c2f-b4e8-3f7a1c9e0d52",
      "platform": "whatsapp",
      "contact_identifier": "919800000001@c.us",
      "reply_type": "faq",
      "trigger_text": "What are your opening hours?",
      "reply_text": "We are open Monday to Saturday, 10 am to 7 pm.",
      "flow_id": null,
      "flow_step_id": null,
      "sent_at": "2026-03-10T11:48:22.903Z",
      "created_at": "2026-03-10T11:48:22.903Z"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  "GET /v1/logs/ai": {
    query: "page=1&page_size=20&feature=ai_reply&status=success&contact=919800000001@c.us",
    responses: [
      {
        status: 200,
        when: "One page of AI calls, newest first. With full=true each row also has system_prompt, final_prompt, request_messages and raw_response.",
        body: `{
  "rows": [
    {
      "id": "a8c2e4f6-1b3d-4e5f-9a7c-0b2d4f6e8a13",
      "platform": "whatsapp",
      "feature": "ai_reply",
      "contact_identifier": "919800000001@c.us",
      "model": "claude-sonnet-4-5",
      "status": "success",
      "user_input": "Do you deliver to Pune?",
      "response_text": "Yes, we deliver to Pune in 2-3 working days.",
      "error_message": null,
      "latency_ms": 1840,
      "input_tokens": 612,
      "output_tokens": 38,
      "cost_usd": 0.002406,
      "created_at": "2026-03-10T12:01:09.455Z"
    }
  ],
  "total": 128,
  "page": 1,
  "page_size": 20
}`,
      },
      {
        status: 400,
        when: "status is not success or error.",
        body: `{
  "error": "invalid_input",
  "message": "status must be success or error"
}`,
      },
      {
        status: 400,
        when: "full is not true or false.",
        body: `{
  "error": "invalid_input",
  "message": "full must be true or false"
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  "GET /v1/logs/ai-costs": {
    responses: [
      {
        status: 200,
        when: "Cost totals, by feature, top 15 contacts and the last 14 days (oldest first), from the newest 20,000 calls.",
        body: `{
  "totals": {
    "today": { "cost": 0.0412, "inputTokens": 10240, "outputTokens": 1180, "calls": 14, "unpriced": 0 },
    "last7": { "cost": 0.3875, "inputTokens": 96310, "outputTokens": 11024, "calls": 131, "unpriced": 0 },
    "last30": { "cost": 1.2093, "inputTokens": 301455, "outputTokens": 34120, "calls": 412, "unpriced": 2 },
    "all": { "cost": 1.5528, "inputTokens": 389002, "outputTokens": 44310, "calls": 538, "unpriced": 9 }
  },
  "byFeature": [
    { "feature": "ai_reply", "cost": 1.1204, "inputTokens": 280115, "outputTokens": 31870, "calls": 352, "unpriced": 9 },
    { "feature": "lead_capture", "cost": 0.2617, "inputTokens": 70402, "outputTokens": 7010, "calls": 121, "unpriced": 0 }
  ],
  "byContact": [
    { "contact": "919800000001@c.us", "platform": "whatsapp", "cost": 0.0931, "inputTokens": 23540, "outputTokens": 2611, "calls": 31, "unpriced": 0 }
  ],
  "byDay": [
    { "day": "2026-03-01", "cost": 0, "calls": 0 },
    { "day": "2026-03-02", "cost": 0.0518, "calls": 17 }
  ],
  "unpriced": 9,
  "truncated": false
}`,
      },
    ],
  },

  "GET /v1/logs/send-limits": {
    responses: [
      {
        status: 200,
        when: "API and campaign sends in the current window against their limits.",
        body: `{
  "api": {
    "sent_in_window": 12,
    "limit": 100,
    "time_frame_minutes": 60,
    "is_limit_exceeded": false
  },
  "campaign": {
    "sent_in_window": 87,
    "limit": 100,
    "time_frame_minutes": 60,
    "is_limit_exceeded": false
  }
}`,
      },
      {
        status: 404,
        when: "Send limits have never been saved, so there is nothing to count against.",
        body: `{
  "error": "not_found",
  "message": "No send-limit settings saved yet"
}`,
      },
    ],
  },

  "GET /v1/logs/mcp": {
    query: "page=1&page_size=50&server=mcp&status=error&caller_kind=oauth",
    responses: [
      {
        status: 200,
        when: "One page of MCP tool calls, newest first. Argument names and sizes only, never their text.",
        body: `{
  "rows": [
    {
      "id": "f3a5c7e9-2b4d-4f6a-8c0e-1d3f5a7c9e24",
      "server": "mcp",
      "tool": "wa_send_text",
      "status": "error",
      "arg_keys": ["chat_id", "message"],
      "arg_sizes": { "chat_id": 19, "message": 64 },
      "caller_kind": "oauth",
      "client_id": "mkt_client_Xq7Lr2Vn9Tb4Kd1Wp6Ys3Hc",
      "error_message": "WhatsApp is not connected",
      "latency_ms": 42,
      "created_at": "2026-03-11T15:27:33.806Z"
    }
  ],
  "total": 1,
  "page": 1,
  "page_size": 50
}`,
      },
      {
        status: 400,
        when: "status is not success or error.",
        body: `{
  "error": "invalid_input",
  "message": "status must be success or error"
}`,
      },
      pagingError,
      pageSizeError,
    ],
  },

  // ─── Connection ────────────────────────────────────────────────────────────

  "GET /v1/whatsapp/status": {
    responses: [
      {
        status: 200,
        when: "Where the session is now. status is off, initializing, qr, authenticated, ready or error.",
        body: `{
  "status": "ready",
  "ready": true,
  "has_qr": false,
  "phone_number": "919800000001",
  "detail": null,
  "desired": true,
  "last_ready_at": "2026-03-12T06:00:14.271Z"
}`,
      },
    ],
  },

  "POST /v1/whatsapp/connect": {
    responses: [
      {
        status: 202,
        when: "The session is starting. Watch GET /v1/whatsapp/status or the QR stream for the QR code and ready.",
        body: `{
  "started": true,
  "status": "initializing"
}`,
      },
    ],
  },

  "POST /v1/whatsapp/disconnect": {
    request: `{
  "forget": false
}`,
    responses: [
      {
        status: 200,
        when: "The session is logged out. The saved login is kept, so connecting again needs no QR scan.",
        body: `{
  "disconnected": true
}`,
      },
      {
        status: 403,
        when: "forget is true and the caller is not the signed-in dashboard owner.",
        body: `{
  "error": "forbidden",
  "message": "forget: true (delete the WhatsApp login) is only available from the dashboard."
}`,
      },
    ],
  },

  "POST /v1/qr/ticket": {
    responses: [
      {
        status: 200,
        when: "A one-time ticket for /v1/qr/stream or /v1/qr/status, good for 60 seconds.",
        body: `{
  "ticket": "pX3vQ9mT1rK7wB2nL5sD8fH4jG6cY0aZeU1iO3tR9qW",
  "expires_in": 60
}`,
      },
    ],
  },

  "GET /v1/qr/stream": {
    query: "ticket=pX3vQ9mT1rK7wB2nL5sD8fH4jG6cY0aZeU1iO3tR9qW",
    responses: [
      {
        status: 200,
        when: "A text/event-stream. First the state right now, then a new event each time the QR code changes, the phone links or the session becomes ready.",
        body: `: connected

data: {"type":"qr","qr":"2@Hk3pX9...,Rt7vB2...,mQ5nL8...","message":"Waiting for QR code scan"}

data: {"type":"waiting","message":"Waiting for QR code scan"}

data: {"type":"loading","progress":45,"message":"Linking your phone"}

data: {"type":"authenticated","message":"WhatsApp authenticated successfully"}

data: {"type":"ready"}
`,
      },
      badTicket,
    ],
  },

  "GET /v1/qr/status": {
    query: "ticket=pX3vQ9mT1rK7wB2nL5sD8fH4jG6cY0aZeU1iO3tR9qW",
    responses: [
      {
        status: 200,
        when: "Whether a QR code is waiting to be scanned and whether the session is ready.",
        body: `{
  "hasQR": true,
  "authenticated": false
}`,
      },
      badTicket,
    ],
  },

  "GET /v1/settings/whatsapp": {
    responses: [
      {
        status: 200,
        when: "Campaign and API send limits, breaks and cooldowns. Defaults fill anything never saved.",
        body: `{
  "campaign": {
    "message_count": 100,
    "time_frame_minutes": 60,
    "break_min_minutes": 5,
    "break_max_minutes": 15
  },
  "api": {
    "message_count": 100,
    "time_frame_minutes": 60,
    "break_min_minutes": 30,
    "break_max_minutes": 60,
    "cooldown_min_seconds": 2,
    "cooldown_max_seconds": 5
  }
}`,
      },
    ],
  },

  "PUT /v1/settings/whatsapp": {
    request: `{
  "campaign": {
    "message_count": 200,
    "break_max_minutes": 20
  },
  "api": {
    "cooldown_min_seconds": 3,
    "cooldown_max_seconds": 8
  }
}`,
    responses: [
      {
        status: 200,
        when: "Saved. The answer is every setting after the change; fields left out kept their value.",
        body: `{
  "campaign": {
    "message_count": 200,
    "time_frame_minutes": 60,
    "break_min_minutes": 5,
    "break_max_minutes": 20
  },
  "api": {
    "message_count": 100,
    "time_frame_minutes": 60,
    "break_min_minutes": 30,
    "break_max_minutes": 60,
    "cooldown_min_seconds": 3,
    "cooldown_max_seconds": 8
  }
}`,
      },
      {
        status: 400,
        when: "The body is not an object, or campaign or api is not an object.",
        body: `{
  "error": "invalid_input",
  "message": "Body must be { campaign?: {...}, api?: {...} }"
}`,
      },
      {
        status: 400,
        when: "Neither campaign nor api was given.",
        body: `{
  "error": "invalid_input",
  "message": "Give campaign and/or api settings to change"
}`,
      },
      {
        status: 400,
        when: "A field name is not a known setting.",
        body: `{
  "error": "invalid_input",
  "message": "Unknown campaign setting: daily_limit"
}`,
      },
      {
        status: 400,
        when: "A value is out of range or not a whole number (each field has its own message).",
        body: `{
  "error": "invalid_input",
  "message": "api.cooldown_min_seconds cannot be more than cooldown_max_seconds"
}`,
      },
    ],
  },

  "GET /v1/settings/log-groups": {
    responses: [
      {
        status: 200,
        when: "The groups told when a campaign message fails, and when an API or group send fails.",
        body: `{
  "campaign_logs": ["120363041234567890@g.us"],
  "api_logs": []
}`,
      },
    ],
  },

  "PUT /v1/settings/log-groups": {
    request: `{
  "campaign_logs": ["120363041234567890@g.us"],
  "api_logs": ["120363049876543210@g.us"]
}`,
    responses: [
      {
        status: 200,
        when: "Saved. An empty list turns that notice off; a list left out keeps its value.",
        body: `{
  "campaign_logs": ["120363041234567890@g.us"],
  "api_logs": ["120363049876543210@g.us"]
}`,
      },
      {
        status: 400,
        when: "The body is not an object, or a list is not an array of strings.",
        body: `{
  "error": "invalid_input",
  "message": "Body must be { campaign_logs?: string[], api_logs?: string[] }"
}`,
      },
      {
        status: 400,
        when: "Neither campaign_logs nor api_logs was given.",
        body: `{
  "error": "invalid_input",
  "message": "Give campaign_logs and/or api_logs"
}`,
      },
      {
        status: 400,
        when: "An id is not a WhatsApp group id.",
        body: `{
  "error": "invalid_input",
  "message": "api_logs: \\"919800000001@c.us\\" is not a WhatsApp group id (…@g.us)"
}`,
      },
      {
        status: 400,
        when: "A list has more than 20 groups.",
        body: `{
  "error": "invalid_input",
  "message": "campaign_logs: at most 20 groups"
}`,
      },
    ],
  },

  "GET /v1/settings/system": {
    responses: [
      {
        status: 200,
        when: "Company name and branding. The webhook URL and password are never sent.",
        body: `{
  "company_name": "Sharma Interiors",
  "tagline": "Homes that feel like you",
  "support_email": "support@example.com",
  "logo_url": "https://example.com/logo.png",
  "favicon_url": null,
  "primary_color": "#128C7E",
  "secondary_color": "#25D366",
  "accent_color": "#25D366",
  "updated_at": "2026-02-18T13:40:26.118Z"
}`,
      },
    ],
  },

  "GET /v1/settings/ai": {
    responses: [
      {
        status: 200,
        when: "Whether AI is set up, the model for each role and feature override, and each key's last 4 characters. Never a key.",
        body: `{
  "configured": true,
  "main": {
    "connection": "Anthropic",
    "provider": "anthropic",
    "model": "claude-sonnet-4-5",
    "key_hint": "…x7Qa"
  },
  "fast": {
    "connection": "OpenAI",
    "provider": "openai",
    "model": "gpt-4o-mini",
    "key_hint": "…3kLm"
  },
  "feature_overrides": [
    {
      "feature": "auto_translation",
      "label": "Auto translation",
      "connection": "OpenAI",
      "provider": "openai",
      "model": "gpt-4o"
    }
  ],
  "connections": [
    {
      "id": "0c8e2a46-9b1d-4f3e-a5c7-6d2b8e0f4a19",
      "name": "Anthropic",
      "provider": "anthropic",
      "key_hint": "…x7Qa",
      "unreadable": false
    },
    {
      "id": "6a4c2e08-3f1b-4d9a-b7e5-8c0a2e4f6b31",
      "name": "OpenAI",
      "provider": "openai",
      "key_hint": "…3kLm",
      "unreadable": false
    }
  ]
}`,
      },
    ],
  },
}
