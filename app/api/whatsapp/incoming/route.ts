/**
 * POST /api/whatsapp/incoming
 * ─────────────────────────────────────────────────────────────────────────────
 * Receives incoming WhatsApp messages from the WhatsApp gateway (e.g. Baileys,
 * WA Business API, or any self-hosted bridge) and triggers webhook automation
 * for contacts that are registered and active in the `webhook_contact` table.
 *
 * Expected request body (JSON):
 * {
 *   "from"        : "971501234567",          // sender phone number (required)
 *   "text"        : "Hello!",                // message body (required)
 *   "timestamp"   : 1715000000,              // unix seconds or ISO string
 *   "message_id"  : "WAMID.xxx"             // optional WhatsApp message ID
 * }
 *
 * Integration notes:
 *   • Protect this endpoint with WEBHOOK_INCOMING_SECRET (Bearer token).
 *   • Forward incoming messages from your WhatsApp gateway to this URL.
 *   • The handler checks the `webhook_contact` table; only active contacts
 *     trigger the outgoing automation webhook.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import {
  buildWebhookPayload,
  dispatchWebhook,
} from "@/lib/webhook/webhook-handler";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface IncomingMessageBody {
  /** Sender phone number — should match contact_number in webhook_contact */
  from: string;
  /** Plain-text message body */
  text: string;
  /** Unix timestamp (seconds) or ISO-8601 string */
  timestamp?: string | number | null;
  /** Optional WhatsApp message ID */
  message_id?: string | null;
}

// ---------------------------------------------------------------------------
// Helper: validate the optional bearer token
// ---------------------------------------------------------------------------

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.WEBHOOK_INCOMING_SECRET;
  // If no secret is configured, allow all requests (dev mode).
  // TODO: Set WEBHOOK_INCOMING_SECRET in production to secure this endpoint.
  if (!secret) return true;

  const authHeader = request.headers.get("authorization") ?? "";
  return authHeader === `Bearer ${secret}`;
}

// ---------------------------------------------------------------------------
// POST handler
// ---------------------------------------------------------------------------

export async function POST(request: NextRequest): Promise<NextResponse> {
  // ── Auth check ─────────────────────────────────────────────────────────────
  if (!isAuthorized(request)) {
    console.warn("[WhatsApp Incoming] Unauthorised request rejected.");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // ── Parse body ─────────────────────────────────────────────────────────────
  let body: IncomingMessageBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 }
    );
  }

  const { from, text, timestamp = null, message_id = null } = body;

  if (!from || typeof from !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: 'from' (sender phone number)." },
      { status: 400 }
    );
  }

  if (!text || typeof text !== "string") {
    return NextResponse.json(
      { error: "Missing or invalid field: 'text' (message body)." },
      { status: 400 }
    );
  }

  const senderPhone = from.trim();

  console.log(
    `[WhatsApp Incoming] Message received from ${senderPhone}: "${text.slice(0, 60)}${text.length > 60 ? "…" : ""}"`
  );

  // ── Look up contact in webhook_contact table ────────────────────────────────
  // Only active contacts trigger webhook automation.
  try {
    const supabase = await createClient();

    const { data: contact, error: dbError } = await supabase
      .from("webhook_contact")
      .select("id, username, contact_number, is_active")
      .eq("contact_number", senderPhone)
      .eq("is_active", true)
      .maybeSingle();

    if (dbError) {
      console.error("[WhatsApp Incoming] Supabase lookup error:", dbError);
      return NextResponse.json(
        { error: "Database error during contact lookup." },
        { status: 500 }
      );
    }

    if (!contact) {
      // Sender is not a registered active webhook contact — silently ignore.
      console.log(
        `[WhatsApp Incoming] No active webhook contact found for ${senderPhone}. Skipping.`
      );
      return NextResponse.json(
        { message: "No active webhook contact for this sender." },
        { status: 200 }
      );
    }

    // ── Build and dispatch webhook payload ──────────────────────────────────
    const payload = buildWebhookPayload({
      username: contact.username,
      phone_number: contact.contact_number,
      message_text: text,
      timestamp,
      message_id,
    });

    const result = await dispatchWebhook(payload);

    if (!result.success) {
      console.error(
        `[WhatsApp Incoming] Webhook dispatch failed for ${senderPhone}:`,
        result.error
      );
      return NextResponse.json(
        { error: "Webhook dispatch failed.", detail: result.error },
        { status: 502 }
      );
    }

    console.log(
      `[WhatsApp Incoming] Webhook dispatched successfully for contact "${contact.username}" (${senderPhone}).`
    );

    return NextResponse.json(
      {
        message: "Webhook dispatched.",
        contact: contact.username,
        phone: senderPhone,
      },
      { status: 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unexpected server error.";
    console.error("[WhatsApp Incoming] Unhandled error:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// GET handler — health check / verification endpoint
// ─────────────────────────────────────────────────────────────────────────────
// Some WhatsApp gateways perform a GET verification challenge before routing
// messages. Adjust the logic below to match your gateway's handshake protocol.
// ---------------------------------------------------------------------------

export async function GET(request: NextRequest): Promise<NextResponse> {
  // TODO: Implement gateway-specific verification (e.g. hub.challenge for Meta API)
  // Example for Meta Cloud API:
  // const mode      = request.nextUrl.searchParams.get("hub.mode");
  // const token     = request.nextUrl.searchParams.get("hub.verify_token");
  // const challenge = request.nextUrl.searchParams.get("hub.challenge");
  // if (mode === "subscribe" && token === process.env.WEBHOOK_VERIFY_TOKEN) {
  //   return new NextResponse(challenge, { status: 200 });
  // }
  // return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  return NextResponse.json(
    { status: "WhatsApp Incoming Webhook — active" },
    { status: 200 }
  );
}
