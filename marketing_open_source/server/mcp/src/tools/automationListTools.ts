import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import {
    LEAD_STATUSES,
    BOOKING_STATUSES,
    TICKET_STATUSES,
    FEEDBACK_STATUSES,
    SENTIMENTS,
    INTENTS,
    listLeads,
    setLeadStatus,
    listBookingRequests,
    setBookingRequestStatus,
    listSupportTickets,
    setSupportTicketStatus,
    listFeedbackRequests,
    listConversationTags,
} from "../../../data/src/automation/lists";
import { listWebhookContacts, addWebhookContact, updateWebhookContact, deleteWebhookContact } from "../../../data/src/webhook/webhookContacts";

// The lists the automations fill (leads, bookings, tickets, feedback, tags) and webhook contacts.
// Same service functions as the dashboard and the /v1 routes.

const limit = z.number().int().min(1).max(500).optional();

export const registerAutomationListTools = (server: McpServer): void => {
    defineTool(server, {
        name: "crm_list_leads",
        title: "List leads",
        description: "Leads found by the lead-capture automation, most recently updated first.",
        inputSchema: { status: z.enum(LEAD_STATUSES).optional(), limit },
        handler: (a) => listLeads(a),
    });

    defineTool(server, {
        name: "crm_set_lead_status",
        title: "Set a lead's status",
        description: "Set a lead's status.",
        inputSchema: { id: z.string(), status: z.enum(LEAD_STATUSES) },
        handler: ({ id, status }) => setLeadStatus(id, status),
    });

    defineTool(server, {
        name: "crm_list_booking_requests",
        title: "List booking requests",
        description: "Booking requests picked out of chats, newest first.",
        inputSchema: { status: z.enum(BOOKING_STATUSES).optional(), limit },
        handler: (a) => listBookingRequests(a),
    });

    defineTool(server, {
        name: "crm_set_booking_request_status",
        title: "Confirm or cancel a booking",
        description: "Confirm or cancel a booking request (or set it back to pending). Sends nothing to the contact.",
        inputSchema: { id: z.string(), status: z.enum(BOOKING_STATUSES) },
        handler: ({ id, status }) => setBookingRequestStatus(id, status),
    });

    defineTool(server, {
        name: "crm_list_support_tickets",
        title: "List support tickets",
        description: "Support tickets opened from chats, newest first.",
        inputSchema: { status: z.enum(TICKET_STATUSES).optional(), limit },
        handler: (a) => listSupportTickets(a),
    });

    defineTool(server, {
        name: "crm_set_support_ticket_status",
        title: "Set a ticket's status",
        description: "Set a support ticket's status. Closing one can make the feedback automation ask the contact for a rating.",
        inputSchema: { id: z.string(), status: z.enum(TICKET_STATUSES) },
        handler: ({ id, status }) => setSupportTicketStatus(id, status),
    });

    defineTool(server, {
        name: "crm_list_feedback_requests",
        title: "List feedback requests",
        description: "Rating requests sent after tickets closed, and the answers, newest first.",
        inputSchema: { status: z.enum(FEEDBACK_STATUSES).optional(), limit },
        handler: (a) => listFeedbackRequests(a),
    });

    defineTool(server, {
        name: "crm_list_conversation_tags",
        title: "List conversation tags",
        description: "Sentiment and intent per chat, most recently updated first.",
        inputSchema: { sentiment: z.enum(SENTIMENTS).optional(), intent: z.enum(INTENTS).optional(), limit },
        handler: (a) => listConversationTags(a),
    });

    defineTool(server, {
        name: "crm_list_webhook_contacts",
        title: "List webhook contacts",
        description: "Numbers whose incoming WhatsApp messages are forwarded to the external webhook.",
        inputSchema: {},
        handler: () => listWebhookContacts(),
    });

    defineTool(server, {
        name: "crm_add_webhook_contact",
        title: "Add a webhook contact",
        description: "Forward this number's incoming messages to the external webhook.",
        inputSchema: { username: z.string().min(1).max(200), contact_number: z.string().min(1).max(40) },
        handler: (a) => addWebhookContact(a),
    });

    defineTool(server, {
        name: "crm_update_webhook_contact",
        title: "Edit a webhook contact",
        description: "Change a webhook contact's name or number, or switch it on or off. Only the fields given change.",
        inputSchema: {
            id: z.number().int().positive(),
            username: z.string().min(1).max(200).optional(),
            contact_number: z.string().min(1).max(40).optional(),
            is_active: z.boolean().optional(),
        },
        handler: ({ id, ...patch }) => updateWebhookContact(id, patch),
    });

    defineTool(server, {
        name: "crm_delete_webhook_contact",
        title: "Delete a webhook contact",
        description: "Remove a webhook contact.",
        inputSchema: { id: z.number().int().positive() },
        handler: ({ id }) => deleteWebhookContact(id),
    });
};
