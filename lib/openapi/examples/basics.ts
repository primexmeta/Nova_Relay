import type { ExampleMap } from "./types"

// Examples for the Auth, Messaging, Templates and Campaigns routes. Shapes follow the handlers in
// server/routes/src (auth, platform, message, group, validateNumber, template, media, campaign). Values are made up.

const TEMPLATE_ID = "3b7e9c1a-5d2f-4e8b-9a6c-1f0d2e3c4b5a"
const AUDIENCE_ID = "a1c4e7f0-2b5d-4c8e-9f1a-3d6b9e2c5f80"
const CAMPAIGN_ID = "c9d2f5a8-1e4b-4a7d-8c0f-2b5e8a1d4c70"

const template = `{
  "id": "${TEMPLATE_ID}",
  "name": "Diwali offer",
  "description": "20% off for returning customers",
  "message_body": "Hi {{name}}, enjoy 20% off this Diwali. Show this message at the counter.",
  "status": "draft",
  "media_url": "/files/whatsapp-media/templates/1765792800000-6d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b-diwali.png",
  "message_type": "text",
  "payload": null,
  "created_at": "2026-12-10T09:30:00.000Z",
  "updated_at": "2026-12-10T09:30:00.000Z"
}`

const templateNotFound = {
  status: 404,
  when: "No template has this id.",
  body: `{
  "error": "not_found",
  "message": "No template with id ${TEMPLATE_ID}"
}`,
}

const campaignNotFound = {
  status: 404,
  when: "No campaign has this id.",
  body: `{
  "error": "not_found",
  "message": "No campaign with id ${CAMPAIGN_ID}"
}`,
}

const notReady = {
  status: 503,
  when: "WhatsApp is not connected yet (starting up or not linked).",
  body: `{
  "error": "not_ready",
  "message": "WhatsApp is not connected yet. Try again shortly."
}`,
}

const scheduled = (id: string, count: number, skipped: number) => `{
  "campaign_id": "${id}",
  "scheduled": ${count},
  "skipped": ${skipped},
  "status": "scheduled"
}`

export const EXAMPLES: ExampleMap = {
  // Auth
  "GET /health": {
    responses: [{ status: 200, when: "The server is up.", body: `{\n  "status": "ok"\n}` }],
  },

  "POST /v1/auth": {
    request: `{
  "phone_number": "919800000001",
  "phone_secret": "your-phone-secret-from-the-API-page"
}`,
    responses: [
      {
        status: 200,
        when: "The number and secret match. Send the token as Authorization: Bearer <token> for 30 minutes.",
        body: `{
  "success": true,
  "token": "<a JWT, valid for 30 minutes>",
  "expires_in": "30m",
  "token_type": "Bearer"
}`,
      },
      {
        status: 400,
        when: "phone_number or phone_secret is missing.",
        body: `{
  "error": "missing_fields",
  "message": "Missing required fields: phone_number and phone_secret"
}`,
      },
      {
        status: 400,
        when: "The body is not a JSON object.",
        body: `{
  "error": "invalid_request",
  "message": "Invalid request body. Make sure Content-Type is application/json"
}`,
      },
      {
        status: 401,
        when: "The number or the secret is wrong (the answer does not say which).",
        body: `{
  "error": "invalid_credentials",
  "message": "Invalid phone number or secret"
}`,
      },
      {
        status: 500,
        when: "Checking the credentials failed on the server.",
        body: `{
  "error": "internal",
  "message": "Could not check the credentials. Try again."
}`,
      },
    ],
  },

  "GET /v1/openapi.json": {
    responses: [
      {
        status: 200,
        when: "Always. The full OpenAPI 3.1 document (shortened here).",
        body: `{
  "openapi": "3.1.0",
  "info": {
    "title": "Nova Relay API",
    "version": "1.0.0",
    "description": "Authentication: ..."
  },
  "servers": [
    { "url": "https://api.example.com" }
  ],
  "tags": [
    { "name": "Auth", "description": "Tokens, health and this spec." }
  ],
  "components": {
    "securitySchemes": {
      "apiKey": { "type": "apiKey", "in": "header", "name": "x-api-key" },
      "bearer": { "type": "http", "scheme": "bearer" }
    }
  },
  "paths": {
    "/health": { "get": { "summary": "Liveness check" } }
  }
}`,
      },
    ],
  },

  "GET /v1/me": {
    responses: [
      {
        status: 200,
        when: "Called with the owner API key. The public key or a /v1/auth token gives kind \"public_key\" and public_routes_only true.",
        body: `{
  "kind": "api_key",
  "scopes": ["read", "write", "admin"],
  "public_routes_only": false
}`,
      },
    ],
  },

  // Messaging
  "POST /v1/message": {
    request: `{
  "phone_number": "919800000001",
  "message": "Hi Priya, your order #4521 is ready for pickup.",
  "media_url": "https://example.com/invoices/4521.pdf"
}`,
    responses: [
      {
        status: 200,
        when: "The message is queued. The worker sends it within about a minute.",
        body: `{
  "success": true,
  "messageId": "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
  "status": "pending",
  "timestamp": "2026-12-15T10:00:00.000Z"
}`,
      },
      {
        status: 400,
        when: "phone_number is missing.",
        body: `{\n  "error": "invalid_input",\n  "message": "phone_number is required"\n}`,
      },
      {
        status: 400,
        when: "Neither message nor media_url is given.",
        body: `{\n  "error": "invalid_input",\n  "message": "Either message or media_url is required"\n}`,
      },
      {
        status: 500,
        when: "The message could not be saved to the queue.",
        body: `{\n  "error": "internal",\n  "message": "Could not queue the message."\n}`,
      },
    ],
  },

  "GET /v1/outbox": {
    query: "status=sent&to_number=919800000001&limit=20",
    responses: [
      {
        status: 200,
        when: "Outgoing messages in the send queue, newest first. Received messages are not listed.",
        body: `{
  "success": true,
  "count": 1,
  "messages": [
    {
      "id": "6f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
      "to_number": "919800000001",
      "message_body": "Hi Priya, your order #4521 is ready for pickup.",
      "media_url": null,
      "timestamp": "2026-12-15T10:00:00.000Z",
      "status": "sent",
      "raw_data": {
        "phone_number": "919800000001",
        "message": "Hi Priya, your order #4521 is ready for pickup."
      },
      "wa_message_id": null,
      "execution_time": "2026-12-15T10:00:00.000Z",
      "auto_replied_at": null,
      "is_opted_out": false,
      "created_at": "2026-12-15T10:00:00.000Z",
      "updated_at": "2026-12-15T10:00:42.000Z"
    }
  ]
}`,
      },
      {
        status: 400,
        when: "limit is not a whole number from 1 to 200.",
        body: `{
  "error": "invalid_input",
  "message": "limit must be 1-200"
}`,
      },
    ],
  },

  "GET /v1/groups": {
    responses: [
      {
        status: 200,
        when: "The WhatsApp groups this number is in.",
        body: `{
  "success": true,
  "count": 2,
  "groups": [
    { "id": "120363041234567890@g.us", "name": "Sales Team" },
    { "id": "120363049876543210@g.us", "name": "Diwali Offers 2026" }
  ]
}`,
      },
      notReady,
    ],
  },

  "POST /v1/groups/send": {
    request: `{
  "group_id": "120363041234567890@g.us",
  "message": "Team, the Diwali offer goes live at 10 am tomorrow."
}`,
    responses: [
      {
        status: 200,
        when: "Sent to the group now. timestamp is in Unix seconds.",
        body: `{
  "success": true,
  "messageId": "true_120363041234567890@g.us_3EB0A1B2C3D4E5F60718",
  "timestamp": 1765792800,
  "groupName": "Sales Team"
}`,
      },
      {
        status: 400,
        when: "group_id is missing.",
        body: `{\n  "error": "invalid_input",\n  "message": "group_id is required"\n}`,
      },
      {
        status: 400,
        when: "group_id is not a WhatsApp group id, for example a one-to-one chat id ending in @c.us.",
        body: `{\n  "error": "invalid_input",\n  "message": "group_id must be a WhatsApp group id ending in @g.us"\n}`,
      },
      {
        status: 400,
        when: "Neither message nor media_url is given.",
        body: `{\n  "error": "invalid_input",\n  "message": "Either message or media_url is required"\n}`,
      },
      {
        status: 404,
        when: "No group with that id, or this number is not in it.",
        body: `{\n  "error": "not_found",\n  "message": "No WhatsApp group with id 120363041234567890@g.us"\n}`,
      },
      notReady,
      {
        status: 500,
        when: "WhatsApp could not send it. A notice also goes to the API log groups.",
        body: `{\n  "error": "internal",\n  "message": "Could not send the message to the group."\n}`,
      },
    ],
  },

  "POST /v1/validate-number": {
    request: `{\n  "phone_number": "+919800000001"\n}`,
    responses: [
      {
        status: 200,
        when: "The number is on WhatsApp.",
        body: `{
  "success": true,
  "isWhatsAppNumber": true,
  "phone_number": "+919800000001",
  "whatsapp_id": "919800000001@c.us",
  "message": "Number is registered on WhatsApp"
}`,
      },
      {
        status: 200,
        when: "The number is not on WhatsApp (no whatsapp_id).",
        body: `{
  "success": true,
  "isWhatsAppNumber": false,
  "phone_number": "+919800000002",
  "message": "Number is not registered on WhatsApp"
}`,
      },
      {
        status: 400,
        when: "phone_number is missing.",
        body: `{\n  "error": "invalid_input",\n  "message": "phone_number is required"\n}`,
      },
      notReady,
      {
        status: 500,
        when: "WhatsApp could not check the number.",
        body: `{\n  "error": "internal",\n  "message": "Could not check the number on WhatsApp."\n}`,
      },
    ],
  },

  // Templates
  "GET /v1/templates": {
    responses: [
      {
        status: 200,
        when: "Every template, newest first. A plain list, no wrapper.",
        body: `[
  ${template.replace(/\n/g, "\n  ")},
  {
    "id": "8e2a4c6f-0b1d-4f3a-9c5e-7d9f1b3d5e70",
    "name": "Appointment reminder",
    "description": null,
    "message_body": "Hi {{name}}, a reminder of your appointment tomorrow at {{time}}.",
    "status": "draft",
    "media_url": null,
    "created_at": "2026-11-28T14:05:00.000Z",
    "updated_at": "2026-11-28T14:05:00.000Z"
  }
]`,
      },
    ],
  },

  "GET /v1/templates/:id": {
    params: { id: TEMPLATE_ID },
    responses: [{ status: 200, when: "The template.", body: template }, templateNotFound],
  },

  "POST /v1/templates": {
    request: `{
  "name": "Diwali offer",
  "description": "20% off for returning customers",
  "message_body": "Hi {{name}}, enjoy 20% off this Diwali. Show this message at the counter.",
  "media_url": "/files/whatsapp-media/templates/1765792800000-6d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b-diwali.png"
}`,
    responses: [
      { status: 201, when: "Created as a draft. Empty strings are saved as null.", body: template },
      {
        status: 400,
        when: "name is missing or blank.",
        body: `{\n  "error": "invalid_input",\n  "message": "name is required"\n}`,
      },
      {
        status: 400,
        when: "name is not a string or is longer than 200 characters.",
        body: `{\n  "error": "invalid_input",\n  "message": "name must be a string of at most 200 characters"\n}`,
      },
      {
        status: 400,
        when: "description, message_body or media_url is not a string or null.",
        body: `{\n  "error": "invalid_input",\n  "message": "message_body must be a string or null"\n}`,
      },
      {
        status: 400,
        when: "message_body is over 65536 characters.",
        body: `{\n  "error": "invalid_input",\n  "message": "message_body is longer than 65536 characters"\n}`,
      },
      {
        status: 400,
        when: "media_url is neither an http(s) URL nor a /files/... URL.",
        body: `{\n  "error": "invalid_input",\n  "message": "media_url must be an http(s) URL or a /files/... URL from POST /v1/media"\n}`,
      },
      {
        status: 400,
        when: 'A poll, event, location or contact template whose payload is missing or incomplete, e.g. {"message_type": "poll", "payload": {"question": "Which flavour?", "options": ["Mango"]}}.',
        body: `{\n  "error": "invalid_input",\n  "message": "The poll needs at least 2 options"\n}`,
      },
    ],
  },

  "PATCH /v1/templates/:id": {
    params: { id: TEMPLATE_ID },
    request: `{
  "message_body": "Hi {{name}}, enjoy 25% off this Diwali. Show this message at the counter.",
  "media_url": ""
}`,
    responses: [
      {
        status: 200,
        when: "Updated. Only the fields sent change; an empty string clears a field.",
        body: `{
  "id": "${TEMPLATE_ID}",
  "name": "Diwali offer",
  "description": "20% off for returning customers",
  "message_body": "Hi {{name}}, enjoy 25% off this Diwali. Show this message at the counter.",
  "status": "draft",
  "media_url": null,
  "created_at": "2026-12-10T09:30:00.000Z",
  "updated_at": "2026-12-15T11:12:00.000Z"
}`,
      },
      {
        status: 400,
        when: "The body has none of the template fields.",
        body: `{\n  "error": "invalid_input",\n  "message": "Nothing to change"\n}`,
      },
      {
        status: 400,
        when: "name is sent but blank.",
        body: `{\n  "error": "invalid_input",\n  "message": "name cannot be empty"\n}`,
      },
      {
        status: 400,
        when: "media_url is neither an http(s) URL nor a /files/... URL.",
        body: `{\n  "error": "invalid_input",\n  "message": "media_url must be an http(s) URL or a /files/... URL from POST /v1/media"\n}`,
      },
      templateNotFound,
    ],
  },

  "DELETE /v1/templates/:id": {
    params: { id: TEMPLATE_ID },
    responses: [
      {
        status: 200,
        when: "Deleted. Campaigns that used it are kept, with template_id set to null.",
        body: `{\n  "id": "${TEMPLATE_ID}",\n  "deleted": true\n}`,
      },
      templateNotFound,
    ],
  },

  "POST /v1/media": {
    responses: [
      {
        status: 201,
        when: "Saved. Use url as a template's media_url.",
        body: `{
  "url": "/files/whatsapp-media/templates/1765792800000-6d1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b-diwali.png",
  "filename": "diwali.png",
  "mimetype": "image/png",
  "size": 248731
}`,
      },
      {
        status: 400,
        when: "No file field and no JSON url.",
        body: `{\n  "error": "invalid_input",\n  "message": "Send a multipart field \\"file\\" or JSON { url }"\n}`,
      },
      {
        status: 400,
        when: "The file is not an image, PDF or Word document.",
        body: `{
  "error": "invalid_input",
  "message": "Invalid file type text/plain; allowed: image/jpeg, image/png, image/gif, image/webp, application/pdf, application/msword, application/vnd.openxmlformats-officedocument.wordprocessingml.document"
}`,
      },
      {
        status: 400,
        when: "The file is empty.",
        body: `{\n  "error": "invalid_input",\n  "message": "The file is empty"\n}`,
      },
      {
        status: 400,
        when: "The url points to a local or private address.",
        body: `{\n  "error": "invalid_input",\n  "message": "That address points to this server's own network"\n}`,
      },
      {
        status: 413,
        when: "The file is over 5 MB.",
        body: `{\n  "error": "payload_too_large",\n  "message": "File size must be less than 5MB"\n}`,
      },
    ],
  },

  // Campaigns
  "GET /v1/campaigns": {
    query: "status=active&limit=20",
    responses: [
      {
        status: 200,
        when: "Campaigns, newest first, each with its send stats. A plain list, no wrapper.",
        body: `[
  {
    "id": "${CAMPAIGN_ID}",
    "name": "Diwali offer",
    "status": "active",
    "audience_id": "${AUDIENCE_ID}",
    "template_id": "${TEMPLATE_ID}",
    "delay_min_minutes": 1,
    "delay_max_minutes": 5,
    "sent_at": null,
    "created_at": "2026-12-12T08:00:00.000Z",
    "updated_at": "2026-12-12T08:05:00.000Z",
    "stats": {
      "total": 120,
      "sent": 84,
      "delivered": 80,
      "read": 61,
      "failed": 2,
      "pending": 34
    }
  }
]`,
      },
      {
        status: 400,
        when: "limit is not a whole number from 1 to 500.",
        body: `{\n  "error": "invalid_input",\n  "message": "limit must be 1-500"\n}`,
      },
      {
        status: 400,
        when: "status is not a known campaign status.",
        body: `{\n  "error": "invalid_input",\n  "message": "status must be one of active, inactive, completed, paused, scheduled"\n}`,
      },
    ],
  },

  "GET /v1/campaigns/:id/poll-results": {
    params: { id: CAMPAIGN_ID },
    responses: [
      {
        status: 200,
        when: "Each option with its votes, the number of voters and the latest votes.",
        body: `{
  "question": "Which flavour should we bake for Saturday?",
  "allow_multiple": false,
  "options": [
    { "name": "Pistachio", "votes": 14 },
    { "name": "Mango", "votes": 9 },
    { "name": "Chocolate", "votes": 21 }
  ],
  "voters": 44,
  "recent": [
    { "voter": "15552000100@c.us", "chat_id": "15552000100@c.us", "options": ["Chocolate"], "updated_at": "2026-12-16T11:20:00.000Z" }
  ]
}`,
      },
      {
        status: 404,
        when: "The campaign's template is not a poll and nobody voted.",
        body: `{\n  "error": "not_found",\n  "message": "This campaign did not send a poll, or nobody has voted yet"\n}`,
      },
    ],
  },

  "GET /v1/campaigns/:id": {
    params: { id: CAMPAIGN_ID },
    query: "log_limit=50",
    responses: [
      {
        status: 200,
        when: "The campaign with its audience and template, stats over the whole log, and the newest log rows.",
        body: `{
  "campaign": {
    "id": "${CAMPAIGN_ID}",
    "name": "Diwali offer",
    "status": "active",
    "audience_id": "${AUDIENCE_ID}",
    "template_id": "${TEMPLATE_ID}",
    "delay_min_minutes": 1,
    "delay_max_minutes": 5,
    "sent_at": null,
    "created_at": "2026-12-12T08:00:00.000Z",
    "updated_at": "2026-12-12T08:05:00.000Z",
    "whatsapp_audiences": { "name": "Returning customers" },
    "whatsapp_templates": {
      "name": "Diwali offer",
      "message_body": "Hi {{name}}, enjoy 20% off this Diwali. Show this message at the counter."
    }
  },
  "stats": {
    "total": 120,
    "sent": 84,
    "delivered": 80,
    "read": 61,
    "failed": 2,
    "pending": 34
  },
  "logs": [
    {
      "id": "5d8a1c4e-7f2b-4d9a-8e1c-3b6f9a2d5c81",
      "campaign_id": "${CAMPAIGN_ID}",
      "contact_id": "e4b7d0a3-6c9f-4b2e-8d5a-1f4c7e0b3d62",
      "status": "sent",
      "message_id": "true_919800000001@c.us_3EB0F1E2D3C4B5A69788",
      "error_message": null,
      "sent_at": "2026-12-12T08:06:10.000Z",
      "delivered_at": "2026-12-12T08:06:12.000Z",
      "read_at": "2026-12-12T09:15:40.000Z",
      "created_at": "2026-12-12T08:00:00.000Z",
      "updated_at": "2026-12-12T09:15:40.000Z",
      "whatsapp_contacts": {
        "phone_number": "919800000001",
        "name": "Priya Sharma"
      }
    }
  ]
}`,
      },
      {
        status: 400,
        when: "log_limit is not a whole number from 0 to 5000.",
        body: `{\n  "error": "invalid_input",\n  "message": "log_limit must be 0-5000"\n}`,
      },
      campaignNotFound,
    ],
  },

  "POST /v1/campaigns/preflight": {
    request: `{
  "audience_id": "${AUDIENCE_ID}",
  "template_id": "${TEMPLATE_ID}"
}`,
    responses: [
      {
        status: 200,
        when: "Counts for a contact audience: total can be sent to, sent already had this template, new have not, opted_out are left out.",
        body: `{
  "total": 118,
  "sent": 84,
  "new": 34,
  "opted_out": 2
}`,
      },
      {
        status: 200,
        when: "A group audience: only the number of linked groups counts.",
        body: `{
  "total": 0,
  "sent": 0,
  "new": 0,
  "opted_out": 0,
  "is_group": true,
  "groups": 3
}`,
      },
      {
        status: 400,
        when: "audience_id or template_id is missing.",
        body: `{\n  "error": "invalid_input",\n  "message": "audience_id and template_id are required"\n}`,
      },
      {
        status: 404,
        when: "No audience has this id.",
        body: `{\n  "error": "not_found",\n  "message": "No audience with id ${AUDIENCE_ID}"\n}`,
      },
    ],
  },

  "POST /v1/campaigns": {
    request: `{
  "audience_id": "${AUDIENCE_ID}",
  "template_id": "${TEMPLATE_ID}",
  "name": "Diwali offer",
  "mode": "new",
  "delay_min_minutes": 1,
  "delay_max_minutes": 5
}`,
    responses: [
      {
        status: 201,
        when: "Created as scheduled. Nothing is sent until its status is set to active.",
        body: scheduled(CAMPAIGN_ID, 34, 2),
      },
      {
        status: 400,
        when: "audience_id or template_id is missing.",
        body: `{\n  "error": "invalid_input",\n  "message": "audience_id and template_id are required"\n}`,
      },
      {
        status: 400,
        when: "mode is not new or all.",
        body: `{\n  "error": "invalid_input",\n  "message": "mode must be new or all"\n}`,
      },
      {
        status: 400,
        when: "contact_ids is not a list of strings, or has over 50000 ids.",
        body: `{\n  "error": "invalid_input",\n  "message": "contact_ids must be a list of contact ids"\n}`,
      },
      {
        status: 400,
        when: "The delays are not whole minutes from 0 to 10080, or min is above max.",
        body: `{\n  "error": "invalid_input",\n  "message": "delay_min and delay_max are whole minutes, 0-10080, with delay_min <= delay_max"\n}`,
      },
      {
        status: 400,
        when: "mode new and every subscribed contact already had this template.",
        body: `{\n  "error": "invalid_input",\n  "message": "Every subscribed contact has already had this template; use mode \\"all\\" to send again."\n}`,
      },
      {
        status: 400,
        when: "None of the given contact_ids can be messaged.",
        body: `{\n  "error": "invalid_input",\n  "message": "None of the selected contacts can be messaged (opted out, unsubscribed or not in this audience)."\n}`,
      },
      {
        status: 400,
        when: "A group audience with no linked groups.",
        body: `{\n  "error": "invalid_input",\n  "message": "This group audience has no linked groups."\n}`,
      },
      templateNotFound,
      {
        status: 404,
        when: "No audience has this id.",
        body: `{\n  "error": "not_found",\n  "message": "No audience with id ${AUDIENCE_ID}"\n}`,
      },
    ],
  },

  "POST /v1/campaigns/:id/status": {
    params: { id: CAMPAIGN_ID },
    request: `{\n  "status": "active"\n}`,
    responses: [
      {
        status: 200,
        when: "Status changed. active starts or resumes sending.",
        body: `{\n  "id": "${CAMPAIGN_ID}",\n  "status": "active"\n}`,
      },
      {
        status: 400,
        when: "status is not active, paused, completed or inactive.",
        body: `{\n  "error": "invalid_input",\n  "message": "status must be active, paused, completed or inactive"\n}`,
      },
      campaignNotFound,
    ],
  },

  "POST /v1/campaigns/:id/resend": {
    params: { id: CAMPAIGN_ID },
    request: `{\n  "name": "Diwali offer, second round"\n}`,
    responses: [
      {
        status: 201,
        when: "A new scheduled campaign to every subscribed contact, named \"<name> (Resend)\". Set it active to send.",
        body: scheduled("f2a5c8e1-4b7d-4e0a-9c3f-6d9b2e5a8c14", 118, 2),
      },
      {
        status: 400,
        when: "name is not a string.",
        body: `{\n  "error": "invalid_input",\n  "message": "name must be a string"\n}`,
      },
      {
        status: 400,
        when: "The campaign's audience or template was deleted.",
        body: `{\n  "error": "invalid_input",\n  "message": "Campaign is missing audience or template information"\n}`,
      },
      {
        status: 400,
        when: "The audience has no subscribed contacts left.",
        body: `{\n  "error": "invalid_input",\n  "message": "No subscribed contacts found in the audience"\n}`,
      },
      campaignNotFound,
    ],
  },

  "DELETE /v1/campaigns/:id": {
    params: { id: CAMPAIGN_ID },
    responses: [
      {
        status: 200,
        when: "Deleted with its send log.",
        body: `{\n  "id": "${CAMPAIGN_ID}",\n  "deleted": true\n}`,
      },
      campaignNotFound,
    ],
  },
}
