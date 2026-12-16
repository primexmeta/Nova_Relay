/**
 * POST /api/whatsapp/incoming
 * ─────────────────────────────────────────────────────────────────────────────
 * Receives incoming WhatsApp messages from a WhatsApp gateway (any self-hosted
 * bridge) and triggers webhook automation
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

import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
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

/** The socket's own address (server.ts stamps it; a client cannot set it through a proxy chain). */
const fromLoopback = (request: NextRequest): boolean => {
  const ip = (request.headers.get("x-mkt-socket-ip") ?? "").replace(/^::ffff:/, "");
  return !request.headers.get("x-forwarded-for") && (ip === "127.0.0.1" || ip === "::1");
};

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.WEBHOOK_INCOMING_SECRET;
  // No secret configured: closed, except for a request from this machine while developing. An open endpoint that
  // triggers outgoing webhooks for anyone is not a default worth having.
  if (!secret) return process.env.NODE_ENV === "development" && fromLoopback(request);

  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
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

  // no phone number or message text in the logs: they are the customer's personal data
  console.log(`[WhatsApp Incoming] Message received (${text.length} characters)`);

  // ── Look up contact in webhook_contact table ────────────────────────────────
  // Only active contacts trigger webhook automation.
  try {
    const db = getDb();

    const { data: contact, error: dbError } = await db
      .from("webhook_contact")
      .select("id, username, contact_number, is_active")
      .eq("contact_number", senderPhone)
      .eq("is_active", true)
      .maybeSingle();

    if (dbError) {
      console.error("[WhatsApp Incoming] database lookup error:", dbError);
      return NextResponse.json(
        { error: "Database error during contact lookup." },
        { status: 500 }
      );
    }

    if (!contact) {
      // Sender is not a registered active webhook contact — silently ignore.
      console.log("[WhatsApp Incoming] Sender is not an active webhook contact. Skipping.");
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
      console.error("[WhatsApp Incoming] Webhook dispatch failed:", result.error);
      // the remote webhook's answer stays in the log; the caller only learns that it failed
      return NextResponse.json({ error: "Webhook dispatch failed." }, { status: 502 });
    }

    console.log(`[WhatsApp Incoming] Webhook dispatched for contact "${contact.username}".`);

    return NextResponse.json(
      {
        message: "Webhook dispatched.",
        contact: contact.username,
        phone: senderPhone,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("[WhatsApp Incoming] Unhandled error:", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// GET handler — health check / verification endpoint
// ─────────────────────────────────────────────────────────────────────────────
// Some WhatsApp gateways perform a GET verification challenge before routing
// messages. Adjust the logic below to match your gateway's handshake protocol.
// ---------------------------------------------------------------------------

export async function GET(): Promise<NextResponse> {
  return NextResponse.json(
    { status: "WhatsApp Incoming Webhook — active" },
    { status: 200 }
  );
}
