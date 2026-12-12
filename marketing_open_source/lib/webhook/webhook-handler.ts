/**
 * Webhook Handler Utility
 * ─────────────────────────────────────────────────────────────────────────────
 * Processes incoming WhatsApp messages and dispatches them to an external
 * webhook endpoint for automation workflows.
 *
 * HOW IT WORKS:
 *   1. Webhook URL and password are configured in System Settings UI
 *   2. Settings are stored in the system_settings table
 *   3. This handler reads from DB and dispatches messages to the external API
 *   4. Optionally override with WEBHOOK_SEND_MESSAGE_API env variable
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { createClient } from "@supabase/supabase-js";
import { safeFetch } from "@/lib/safe-fetch";

// Helper to create admin Supabase client
const createSupabaseAdminClient = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

/** Shape of the payload sent to the external automation webhook */
export interface WebhookPayload {
  /** Display name of the contact stored in webhook_contact */
  username: string;
  /** Phone number of the sender (e.g. "971501234567") */
  phone_number: string;
  /** Plain-text body of the incoming WhatsApp message */
  message_text: string;
  /** ISO-8601 timestamp when the message was received */
  message_timestamp: string;
  /** WhatsApp message ID, if provided by the WhatsApp gateway */
  whatsapp_message_id: string | null;
}

/** Result returned by dispatchWebhook */
export interface WebhookDispatchResult {
  success: boolean;
  /** HTTP status from the external API (if the call was made) */
  status?: number;
  error?: string;
}

/**
 * Fetches webhook settings from database
 */
async function getWebhookSettings(): Promise<{
  webhook_url: string | null;
  webhook_password: string | null;
}> {
  try {
    const supabase = createSupabaseAdminClient();
    const { data, error } = await supabase
      .from("system_settings")
      .select("webhook_url, webhook_password")
      .single();

    if (error || !data) {
      console.warn(
        "[WebhookHandler] No webhook settings found in database:",
        error?.message
      );
      return { webhook_url: null, webhook_password: null };
    }

    return {
      webhook_url: data.webhook_url,
      webhook_password: data.webhook_password,
    };
  } catch (err) {
    console.error("[WebhookHandler] Failed to fetch webhook settings:", err);
    return { webhook_url: null, webhook_password: null };
  }
}

/**
 * Dispatches a webhook payload to the external automation API.
 *
 * @param payload - The structured data to send.
 * @returns A result object indicating success or failure.
 */
export async function dispatchWebhook(
  payload: WebhookPayload
): Promise<WebhookDispatchResult> {
  console.log("[WebhookHandler] Preparing webhook dispatch:", {
    username: payload.username,
    phone_number: payload.phone_number,
    message_timestamp: payload.message_timestamp,
  });

  try {
    // Get webhook URL from env variable (priority) or database
    let WEBHOOK_URL = process.env.WEBHOOK_SEND_MESSAGE_API;
    let WEBHOOK_PASSWORD: string | null = null;

    // If not in env, fetch from database
    if (!WEBHOOK_URL) {
      const settings = await getWebhookSettings();
      WEBHOOK_URL = settings.webhook_url || undefined;
      WEBHOOK_PASSWORD = settings.webhook_password;
    } else {
      // If URL is from env, try to get password from database
      const settings = await getWebhookSettings();
      WEBHOOK_PASSWORD = settings.webhook_password;
    }

    // Validate that webhook URL is configured
    if (!WEBHOOK_URL) {
      const error =
        "Webhook URL not configured. Please set it in System Settings or WEBHOOK_SEND_MESSAGE_API env variable.";
      console.error(`[WebhookHandler] ${error}`);
      return { success: false, error };
    }

    console.log(`[WebhookHandler] Dispatching to: ${WEBHOOK_URL}`);

    // Make the API call
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };

    // Add authorization if password is configured
    if (WEBHOOK_PASSWORD) {
      headers["Authorization"] = `Bearer ${WEBHOOK_PASSWORD}`;
    }

    // WEBHOOK_URL is a customer's: it must not reach this server's own network
    const response = await safeFetch(WEBHOOK_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error(
        `[WebhookHandler] External API responded with ${response.status}:`,
        text
      );
      return { success: false, status: response.status, error: text };
    }

    console.log(
      `[WebhookHandler] Webhook dispatched successfully (${response.status})`,
      payload
    );
    return { success: true, status: response.status };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown webhook dispatch error";
    console.error("[WebhookHandler] Dispatch failed:", message);
    return { success: false, error: message };
  }
}

/**
 * Builds the standard webhook payload from raw incoming message data.
 *
 * @param username        - Contact name from webhook_contact table.
 * @param phone_number    - Sender's phone number.
 * @param message_text    - Body of the incoming WhatsApp message.
 * @param timestamp       - Unix timestamp (seconds) or ISO string from gateway.
 * @param message_id      - WhatsApp message ID (optional).
 */
export function buildWebhookPayload({
  username,
  phone_number,
  message_text,
  timestamp,
  message_id,
}: {
  username: string;
  phone_number: string;
  message_text: string;
  timestamp: string | number | null;
  message_id?: string | null;
}): WebhookPayload {
  // Normalise timestamp to ISO-8601
  let isoTimestamp: string;
  if (!timestamp) {
    isoTimestamp = new Date().toISOString();
  } else if (typeof timestamp === "number") {
    isoTimestamp = new Date(timestamp * 1000).toISOString();
  } else {
    isoTimestamp = isNaN(Date.parse(timestamp))
      ? new Date().toISOString()
      : new Date(timestamp).toISOString();
  }

  return {
    username,
    phone_number,
    message_text,
    message_timestamp: isoTimestamp,
    whatsapp_message_id: message_id ?? null,
  };
}
