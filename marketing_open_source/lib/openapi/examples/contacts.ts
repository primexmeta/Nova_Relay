import type { ExampleMap } from "./types"

// Examples for the Contacts and Webhook contacts routes. Shapes follow contactRoutes.ts, audienceRoutes.ts,
// optOutRoutes.ts, webhookContactRoutes.ts and app/api/whatsapp/incoming/route.ts. All values are made up.

const AUDIENCE_ID = "3f6b2c1e-8a4d-4e7b-9c2f-5d1a7e9b0c42"
const GROUP_AUDIENCE_ID = "a7d4e2b9-1c3f-4b8e-8d6a-2f9c0e5b7a13"
const CONTACT_ID = "c2e9a4f1-6b3d-4a8c-9e7f-1d5b8a2c6e90"
const CONTACT_ID_2 = "e81f3b7a-2d4c-4f9e-a6b1-7c0d9e3f5a28"
const AUDIENCE_CONTACT_ID = "5b8d1e3a-9f2c-4d7b-8e6a-3c1f0b9d4e57"
const AUDIENCE_CONTACT_ID_2 = "9a2c7e4b-3d1f-4b6a-9c8e-0f5d2b7a1e36"

export const EXAMPLES: ExampleMap = {
  // ── Contacts page ──────────────────────────────────────────────────────────────────────────────
  "GET /v1/contacts": {
    query: "search=priya&limit=20&offset=0",
    responses: [
      {
        status: 200,
        when: "The contacts matching the filters, newest first, and the total count.",
        body: `{
  "contacts": [
    {
      "id": "${CONTACT_ID}",
      "audience_id": "${AUDIENCE_ID}",
      "phone_number": "+919800000001",
      "name": "Priya Sharma",
      "ai_auto_reply": true,
      "custom_fields": { "city": "Pune" },
      "created_at": "2026-11-02T09:14:22.418Z",
      "updated_at": "2026-11-20T12:03:51.007Z"
    },
    {
      "id": "${CONTACT_ID_2}",
      "audience_id": "${AUDIENCE_ID}",
      "phone_number": "+919800000002",
      "name": "Priyanka Rao",
      "ai_auto_reply": false,
      "custom_fields": null,
      "created_at": "2026-10-28T15:40:09.112Z",
      "updated_at": "2026-10-28T15:40:09.112Z"
    }
  ],
  "total": 2
}`,
      },
      {
        status: 400,
        when: "limit is not a whole number from 1 to 500.",
        body: `{
  "error": "invalid_input",
  "message": "limit must be 1-500"
}`,
      },
      {
        status: 400,
        when: "offset is negative or not a number.",
        body: `{
  "error": "invalid_input",
  "message": "offset must be 0 or more"
}`,
      },
    ],
  },

  "POST /v1/contacts": {
    request: `{
  "audience_id": "${AUDIENCE_ID}",
  "phone_number": "+919800000001",
  "name": "Priya Sharma",
  "ai_auto_reply": true
}`,
    responses: [
      {
        status: 201,
        when: "The contact was saved.",
        body: `{
  "id": "${CONTACT_ID}",
  "audience_id": "${AUDIENCE_ID}",
  "phone_number": "+919800000001",
  "name": "Priya Sharma",
  "ai_auto_reply": true,
  "custom_fields": null,
  "created_at": "2026-12-15T10:22:47.301Z",
  "updated_at": "2026-12-15T10:22:47.301Z"
}`,
      },
      {
        status: 400,
        when: "audience_id is missing.",
        body: `{
  "error": "invalid_input",
  "message": "audience_id is required"
}`,
      },
      {
        status: 400,
        when: "phone_number is not 8-15 digits.",
        body: `{
  "error": "invalid_input",
  "message": "phone_number must be 8-15 digits, optionally starting with +"
}`,
      },
      {
        status: 400,
        when: "ai_auto_reply is not true or false.",
        body: `{
  "error": "invalid_input",
  "message": "ai_auto_reply must be true or false"
}`,
      },
      {
        status: 404,
        when: "No audience has that id.",
        body: `{
  "error": "not_found",
  "message": "No audience with id ${AUDIENCE_ID}"
}`,
      },
      {
        status: 409,
        when: "The number is already saved in that audience.",
        body: `{
  "error": "conflict",
  "message": "This number is already saved in that audience"
}`,
      },
    ],
  },

  "PATCH /v1/contacts/:id": {
    params: { id: CONTACT_ID },
    request: `{
  "ai_auto_reply": false,
  "name": "Priya S.",
  "custom_fields": { "city": "Mumbai" }
}`,
    responses: [
      {
        status: 200,
        when: "The contact after the change.",
        body: `{
  "id": "${CONTACT_ID}",
  "audience_id": "${AUDIENCE_ID}",
  "phone_number": "+919800000001",
  "name": "Priya S.",
  "ai_auto_reply": false,
  "custom_fields": { "city": "Mumbai" },
  "created_at": "2026-11-02T09:14:22.418Z",
  "updated_at": "2026-12-15T10:31:05.864Z"
}`,
      },
      {
        status: 400,
        when: "The body has none of the fields that can change.",
        body: `{
  "error": "invalid_input",
  "message": "Nothing to change"
}`,
      },
      {
        status: 400,
        when: "custom_fields is not an object or null.",
        body: `{
  "error": "invalid_input",
  "message": "custom_fields must be an object or null"
}`,
      },
      {
        status: 404,
        when: "No contact has that id.",
        body: `{
  "error": "not_found",
  "message": "No contact with id ${CONTACT_ID}"
}`,
      },
      {
        status: 409,
        when: "The new number is already saved in the same audience. The message is the database's own text.",
        body: `{
  "error": "conflict",
  "message": "UNIQUE constraint failed: whatsapp_contacts.audience_id, whatsapp_contacts.phone_number"
}`,
      },
    ],
  },

  // ── Audiences ──────────────────────────────────────────────────────────────────────────────────
  "GET /v1/audience": {
    responses: [
      {
        status: 200,
        when: "Every audience, newest first, with its contact count (linked groups for a group audience).",
        body: `{
  "success": true,
  "count": 2,
  "audiences": [
    {
      "id": "${AUDIENCE_ID}",
      "name": "Diwali leads",
      "description": "Website sign-ups from October",
      "is_group": false,
      "created_at": "2026-10-05T08:30:00.000Z",
      "contact_count": 120
    },
    {
      "id": "${GROUP_AUDIENCE_ID}",
      "name": "Community groups",
      "description": null,
      "is_group": true,
      "created_at": "2026-09-18T11:12:44.250Z",
      "contact_count": 3
    }
  ]
}`,
      },
    ],
  },

  "POST /v1/audience": {
    request: `{
  "name": "Diwali leads",
  "description": "Website sign-ups from October",
  "is_group": false
}`,
    responses: [
      {
        status: 201,
        when: "The audience was created.",
        body: `{
  "id": "${AUDIENCE_ID}",
  "name": "Diwali leads",
  "description": "Website sign-ups from October",
  "is_group": false,
  "created_at": "2026-12-15T10:05:12.640Z"
}`,
      },
      {
        status: 400,
        when: "name is missing, blank or longer than 200 characters.",
        body: `{
  "error": "invalid_input",
  "message": "name is required (1-200 characters)"
}`,
      },
      {
        status: 400,
        when: "is_group is not true or false.",
        body: `{
  "error": "invalid_input",
  "message": "is_group must be true or false"
}`,
      },
    ],
  },

  "POST /v1/audience/upload-contacts": {
    request: `{
  "audiences": { "id": "${AUDIENCE_ID}" },
  "contacts": [
    { "phone_number": "+919800000001", "name": "Priya Sharma", "company_name": "Sharma Textiles" },
    { "phone_number": "+919800000002", "name": "Rahul Verma" }
  ]
}`,
    responses: [
      {
        status: 200,
        when: "The upload ran. Rows that could not be added are listed in errors with a reason.",
        body: `{
  "success": true,
  "total": 2,
  "uploaded": 1,
  "failed": 1,
  "contacts": [
    {
      "id": "${AUDIENCE_CONTACT_ID}",
      "audience_id": "${AUDIENCE_ID}",
      "phone_number": "+919800000001",
      "name": "Priya Sharma",
      "company_name": "Sharma Textiles",
      "status": "new",
      "subscription_status": "subscribed",
      "source": "api_upload",
      "custom_fields": null,
      "created_at": "2026-12-15T10:12:30.915Z"
    }
  ],
  "errors": [
    {
      "contact": { "phone_number": "+919800000002", "name": "Rahul Verma" },
      "error": "Already in this audience",
      "errorCode": "duplicate_contact_found"
    }
  ]
}`,
      },
      {
        status: 400,
        when: "audiences.id is missing.",
        body: `{
  "error": "invalid_input",
  "message": "audiences.id is required"
}`,
      },
      {
        status: 400,
        when: "contacts is missing or empty.",
        body: `{
  "error": "invalid_input",
  "message": "contacts array is required and must not be empty"
}`,
      },
      {
        status: 400,
        when: "A contact has no phone_number.",
        body: `{
  "error": "invalid_input",
  "message": "All contacts must have phone_number"
}`,
      },
      {
        status: 400,
        when: "More than 5000 contacts were sent in one call.",
        body: `{
  "error": "invalid_input",
  "message": "At most 5000 contacts per call"
}`,
      },
      {
        status: 400,
        when: "The audience holds WhatsApp groups, not phone contacts.",
        body: `{
  "error": "invalid_input",
  "message": "Audience Community groups is a group audience; link groups to it instead"
}`,
      },
      {
        status: 404,
        when: "No audience has that id.",
        body: `{
  "error": "not_found",
  "message": "No audience with id ${AUDIENCE_ID}"
}`,
      },
    ],
  },

  "GET /v1/audience/:id": {
    params: { id: AUDIENCE_ID },
    query: "limit=50&offset=0",
    responses: [
      {
        status: 200,
        when: "The audience and one page of its contacts, newest first.",
        body: `{
  "audience": {
    "id": "${AUDIENCE_ID}",
    "name": "Diwali leads",
    "description": "Website sign-ups from October",
    "is_group": false,
    "created_at": "2026-10-05T08:30:00.000Z",
    "contact_count": 120
  },
  "contacts": [
    {
      "id": "${AUDIENCE_CONTACT_ID}",
      "audience_id": "${AUDIENCE_ID}",
      "phone_number": "+919800000001",
      "name": "Priya Sharma",
      "company_name": "Sharma Textiles",
      "status": "new",
      "subscription_status": "subscribed",
      "source": "api_upload",
      "custom_fields": null,
      "created_at": "2026-12-15T10:12:30.915Z"
    },
    {
      "id": "${AUDIENCE_CONTACT_ID_2}",
      "audience_id": "${AUDIENCE_ID}",
      "phone_number": "919800000003",
      "name": "Anjali Mehta",
      "company_name": null,
      "status": "new",
      "subscription_status": "unsubscribed",
      "source": "import",
      "custom_fields": { "plan": "gold" },
      "created_at": "2026-11-21T07:45:18.004Z"
    }
  ],
  "total": 120,
  "limit": 50,
  "offset": 0
}`,
      },
      {
        status: 400,
        when: "limit is not a whole number from 1 to 500.",
        body: `{
  "error": "invalid_input",
  "message": "limit must be 1-500"
}`,
      },
      {
        status: 400,
        when: "offset is negative or not a number.",
        body: `{
  "error": "invalid_input",
  "message": "offset must be 0 or more"
}`,
      },
      {
        status: 404,
        when: "No audience has that id.",
        body: `{
  "error": "not_found",
  "message": "No audience with id ${AUDIENCE_ID}"
}`,
      },
    ],
  },

  "DELETE /v1/audience/:id": {
    params: { id: AUDIENCE_ID },
    responses: [
      {
        status: 200,
        when: "The audience, its contacts and its linked groups were deleted.",
        body: `{
  "id": "${AUDIENCE_ID}",
  "deleted": true
}`,
      },
      {
        status: 404,
        when: "No audience has that id.",
        body: `{
  "error": "not_found",
  "message": "No audience with id ${AUDIENCE_ID}"
}`,
      },
    ],
  },

  "PATCH /v1/audience/:id/contacts/:contactId": {
    params: { id: AUDIENCE_ID, contactId: AUDIENCE_CONTACT_ID },
    request: `{
  "name": "Priya Sharma",
  "company_name": "Sharma Silks",
  "subscription_status": "subscribed",
  "custom_fields": { "city": "Pune" }
}`,
    responses: [
      {
        status: 200,
        when: "The contact after the change.",
        body: `{
  "id": "${AUDIENCE_CONTACT_ID}",
  "audience_id": "${AUDIENCE_ID}",
  "phone_number": "+919800000001",
  "name": "Priya Sharma",
  "company_name": "Sharma Silks",
  "status": "new",
  "subscription_status": "subscribed",
  "source": "api_upload",
  "custom_fields": { "city": "Pune" },
  "created_at": "2026-12-15T10:12:30.915Z"
}`,
      },
      {
        status: 400,
        when: "The body has none of the fields that can change.",
        body: `{
  "error": "invalid_input",
  "message": "Nothing to change"
}`,
      },
      {
        status: 400,
        when: "subscription_status is not subscribed or unsubscribed.",
        body: `{
  "error": "invalid_input",
  "message": "subscription_status must be subscribed or unsubscribed"
}`,
      },
      {
        status: 400,
        when: "phone_number is not 8-15 digits.",
        body: `{
  "error": "invalid_input",
  "message": "phone_number must be 8-15 digits, optionally starting with +"
}`,
      },
      {
        status: 404,
        when: "No contact with that id is in this audience.",
        body: `{
  "error": "not_found",
  "message": "No contact with id ${AUDIENCE_CONTACT_ID} in audience ${AUDIENCE_ID}"
}`,
      },
      {
        status: 409,
        when: "The new number is already in this audience. The message is the database's own text.",
        body: `{
  "error": "conflict",
  "message": "UNIQUE constraint failed: whatsapp_audience_contacts.audience_id, whatsapp_audience_contacts.phone_number"
}`,
      },
    ],
  },

  "POST /v1/audience/:id/contacts/delete": {
    params: { id: AUDIENCE_ID },
    request: `{
  "contact_ids": [
    "${AUDIENCE_CONTACT_ID}",
    "${AUDIENCE_CONTACT_ID_2}"
  ]
}`,
    responses: [
      {
        status: 200,
        when: "The contacts found in this audience were deleted; ids not found are skipped.",
        body: `{
  "deleted": 2
}`,
      },
      {
        status: 400,
        when: "contact_ids is not a list of 1-5000 ids.",
        body: `{
  "error": "invalid_input",
  "message": "contact_ids must be a list of 1-5000 ids"
}`,
      },
      {
        status: 404,
        when: "None of the ids are contacts in this audience.",
        body: `{
  "error": "not_found",
  "message": "None of those contacts exist in this audience"
}`,
      },
    ],
  },

  "POST /v1/audience/:id/contacts/unsubscribe": {
    params: { id: AUDIENCE_ID },
    request: `{
  "contact_ids": [
    "${AUDIENCE_CONTACT_ID}"
  ]
}`,
    responses: [
      {
        status: 200,
        when: "The contacts are now unsubscribed; campaigns and one-to-one sends skip them.",
        body: `{
  "unsubscribed": 1
}`,
      },
      {
        status: 400,
        when: "contact_ids is not a list of 1-5000 ids.",
        body: `{
  "error": "invalid_input",
  "message": "contact_ids must be a list of 1-5000 ids"
}`,
      },
      {
        status: 404,
        when: "None of the ids are contacts in this audience.",
        body: `{
  "error": "not_found",
  "message": "None of those contacts exist in this audience"
}`,
      },
    ],
  },

  "GET /v1/audience/:id/groups": {
    params: { id: GROUP_AUDIENCE_ID },
    responses: [
      {
        status: 200,
        when: "The WhatsApp groups linked to the audience. An unknown audience id gives an empty list.",
        body: `[
  {
    "id": 14,
    "group_id": "120363041234567890@g.us",
    "group_name": "Pune Runners Club"
  },
  {
    "id": 15,
    "group_id": "120363049876543210@g.us",
    "group_name": "Weekend Bakers"
  }
]`,
      },
    ],
  },

  "POST /v1/audience/:id/groups": {
    params: { id: GROUP_AUDIENCE_ID },
    request: `{
  "groups": [
    { "group_id": "120363041234567890@g.us", "group_name": "Pune Runners Club" },
    { "group_id": "120363049876543210@g.us" }
  ]
}`,
    responses: [
      {
        status: 201,
        when: "The new groups were linked. Groups that were linked already are listed, not treated as errors.",
        body: `{
  "linked": [
    {
      "id": 16,
      "audience_id": "${GROUP_AUDIENCE_ID}",
      "group_id": "120363041234567890@g.us",
      "group_name": "Pune Runners Club",
      "created_at": "2026-12-15T10:40:02.733Z"
    }
  ],
  "already_linked": [
    "120363049876543210@g.us"
  ]
}`,
      },
      {
        status: 400,
        when: "groups is not a list of 1-500 items.",
        body: `{
  "error": "invalid_input",
  "message": "groups must be a list of 1-500 { group_id, group_name? }"
}`,
      },
      {
        status: 400,
        when: "A group has no group_id string, or group_name is not a string.",
        body: `{
  "error": "invalid_input",
  "message": "each group needs a group_id string; group_name is optional"
}`,
      },
      {
        status: 400,
        when: "A group_id is not a WhatsApp group id ending in @g.us.",
        body: `{
  "error": "invalid_input",
  "message": "group_id must be a WhatsApp group id ending in @g.us (got \\"919800000001@c.us\\")"
}`,
      },
      {
        status: 400,
        when: "The audience holds phone contacts, not groups.",
        body: `{
  "error": "invalid_input",
  "message": "Audience Diwali leads holds phone contacts; only group audiences take groups"
}`,
      },
      {
        status: 404,
        when: "No audience has that id.",
        body: `{
  "error": "not_found",
  "message": "No audience with id ${GROUP_AUDIENCE_ID}"
}`,
      },
    ],
  },

  "DELETE /v1/audience/:id/groups/:groupId": {
    params: { id: GROUP_AUDIENCE_ID, groupId: "120363041234567890@g.us" },
    responses: [
      {
        status: 200,
        when: "The group is no longer linked to the audience. The WhatsApp group itself is untouched.",
        body: `{
  "audience_id": "${GROUP_AUDIENCE_ID}",
  "group_id": "120363041234567890@g.us",
  "unlinked": true
}`,
      },
      {
        status: 404,
        when: "That group is not linked to this audience.",
        body: `{
  "error": "not_found",
  "message": "Group 120363041234567890@g.us is not linked to audience ${GROUP_AUDIENCE_ID}"
}`,
      },
    ],
  },

  // ── Opt-outs ───────────────────────────────────────────────────────────────────────────────────
  "GET /v1/opt-outs/check": {
    query: "contact=919800000001",
    responses: [
      {
        status: 200,
        when: "Whether the number is opted out, and why. A group id is never opted out.",
        body: `{
  "contact": "919800000001@c.us",
  "opted_out": true,
  "reasons": [
    "stop_reply",
    "unsubscribed"
  ]
}`,
      },
      {
        status: 400,
        when: "contact is missing.",
        body: `{
  "error": "invalid_input",
  "message": "contact is required (a phone number or WhatsApp id)"
}`,
      },
    ],
  },

  "POST /v1/opt-outs": {
    request: `{
  "contact": "+91 98000 00001"
}`,
    responses: [
      {
        status: 201,
        when: "The number is on the STOP list, stored as <digits>@c.us. Sending it again is fine.",
        body: `{
  "contact": "919800000001@c.us",
  "opted_out": true
}`,
      },
      {
        status: 400,
        when: "contact is missing or blank.",
        body: `{
  "error": "invalid_input",
  "message": "contact is required (a phone number or WhatsApp id)"
}`,
      },
      {
        status: 400,
        when: "contact is a group id.",
        body: `{
  "error": "invalid_input",
  "message": "Groups cannot be opted out; opt-out is for one-to-one numbers"
}`,
      },
      {
        status: 400,
        when: "contact has no digits and is not a WhatsApp id.",
        body: `{
  "error": "invalid_input",
  "message": "contact must be a phone number or a WhatsApp id"
}`,
      },
    ],
  },

  // ── Webhook contacts ───────────────────────────────────────────────────────────────────────────
  "GET /v1/webhook-contacts": {
    responses: [
      {
        status: 200,
        when: "Every webhook contact, newest first.",
        body: `[
  {
    "id": 7,
    "username": "Priya Sharma",
    "contact_number": "919800000001",
    "is_active": true,
    "created_at": "2026-12-01T08:20:11.502Z"
  },
  {
    "id": 6,
    "username": "Rahul Verma",
    "contact_number": "919800000002",
    "is_active": false,
    "created_at": "2026-11-24T16:05:47.918Z"
  }
]`,
      },
    ],
  },

  "POST /v1/webhook-contacts": {
    request: `{
  "username": "Priya Sharma",
  "contact_number": "919800000001"
}`,
    responses: [
      {
        status: 201,
        when: "The number was added and is active.",
        body: `{
  "id": 7,
  "username": "Priya Sharma",
  "contact_number": "919800000001",
  "is_active": true,
  "created_at": "2026-12-15T10:48:30.226Z"
}`,
      },
      {
        status: 400,
        when: "username is missing or blank.",
        body: `{
  "error": "invalid_input",
  "message": "username is required"
}`,
      },
      {
        status: 400,
        when: "contact_number is missing or blank.",
        body: `{
  "error": "invalid_input",
  "message": "contact_number is required"
}`,
      },
      {
        status: 400,
        when: "contact_number is longer than 40 characters.",
        body: `{
  "error": "invalid_input",
  "message": "contact_number is too long"
}`,
      },
      {
        status: 409,
        when: "That number is already listed.",
        body: `{
  "error": "conflict",
  "message": "A contact with this number already exists."
}`,
      },
    ],
  },

  "PATCH /v1/webhook-contacts/:id": {
    params: { id: "7" },
    request: `{
  "is_active": false
}`,
    responses: [
      {
        status: 200,
        when: "The webhook contact after the change.",
        body: `{
  "id": 7,
  "username": "Priya Sharma",
  "contact_number": "919800000001",
  "is_active": false,
  "created_at": "2026-12-01T08:20:11.502Z"
}`,
      },
      {
        status: 400,
        when: "The id is not a positive whole number.",
        body: `{
  "error": "invalid_input",
  "message": "id must be a positive whole number"
}`,
      },
      {
        status: 400,
        when: "The body has none of username, contact_number or is_active.",
        body: `{
  "error": "invalid_input",
  "message": "Nothing to change: give username, contact_number or is_active"
}`,
      },
      {
        status: 400,
        when: "is_active is not true or false.",
        body: `{
  "error": "invalid_input",
  "message": "is_active must be true or false"
}`,
      },
      {
        status: 404,
        when: "No webhook contact has that id.",
        body: `{
  "error": "not_found",
  "message": "No webhook contact with id 7"
}`,
      },
      {
        status: 409,
        when: "Another webhook contact already has the new number.",
        body: `{
  "error": "conflict",
  "message": "A contact with this number already exists."
}`,
      },
    ],
  },

  "DELETE /v1/webhook-contacts/:id": {
    params: { id: "7" },
    responses: [
      {
        status: 200,
        when: "The webhook contact was deleted.",
        body: `{
  "id": 7,
  "deleted": true
}`,
      },
      {
        status: 400,
        when: "The id is not a positive whole number.",
        body: `{
  "error": "invalid_input",
  "message": "id must be a positive whole number"
}`,
      },
      {
        status: 404,
        when: "No webhook contact has that id.",
        body: `{
  "error": "not_found",
  "message": "No webhook contact with id 7"
}`,
      },
    ],
  },

  // Next.js route, not under /v1: its errors are { "error": "<sentence>" }
  "POST /api/whatsapp/incoming": {
    request: `{
  "from": "919800000001",
  "text": "Hi, is the order shipped?",
  "timestamp": 1797310800,
  "message_id": "3EB0A1B2C3D4E5F60718"
}`,
    responses: [
      {
        status: 200,
        when: "The sender is an active webhook contact and the message was forwarded to your webhook.",
        body: `{
  "message": "Webhook dispatched.",
  "contact": "Priya Sharma",
  "phone": "919800000001"
}`,
      },
      {
        status: 200,
        when: "The sender is not an active webhook contact, so nothing was forwarded.",
        body: `{
  "message": "No active webhook contact for this sender."
}`,
      },
      {
        status: 400,
        when: "The body is not valid JSON.",
        body: `{
  "error": "Invalid JSON body."
}`,
      },
      {
        status: 400,
        when: "from is missing or not a string.",
        body: `{
  "error": "Missing or invalid field: 'from' (sender phone number)."
}`,
      },
      {
        status: 400,
        when: "text is missing or not a string.",
        body: `{
  "error": "Missing or invalid field: 'text' (message body)."
}`,
      },
      {
        status: 401,
        when: "The Bearer secret is wrong or missing, or no WEBHOOK_INCOMING_SECRET is set outside development.",
        body: `{
  "error": "Unauthorized"
}`,
      },
      {
        status: 502,
        when: "Your webhook could not be reached or no webhook URL is set.",
        body: `{
  "error": "Webhook dispatch failed.",
  "detail": "Webhook URL not configured. Please set it in System Settings or WEBHOOK_SEND_MESSAGE_API env variable."
}`,
      },
    ],
  },
}
