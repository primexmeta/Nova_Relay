/**
 * Webhook Handler Utility
 * ─────────────────────────────────────────────────────────────────────────────
 * Processes incoming WhatsApp messages and dispatches them to an external
 * webhook endpoint for automation workflows.
 *
 * HOW TO WIRE THE REAL API:
 *   1. Set WEBHOOK_AUTOMATION_URL in your .env file (or Vercel env vars).
 *   2. Optionally set WEBHOOK_AUTOMATION_SECRET for Bearer auth.
 *   3. Uncomment the fetch block inside `dispatchWebhook()`.
 * ─────────────────────────────────────────────────────────────────────────────
 */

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
 * Builds and (optionally) dispatches a webhook payload to the external API.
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
    // ─── TODO: Replace with real API endpoint ───────────────────────────────
    // Uncomment the block below and set WEBHOOK_AUTOMATION_URL in your .env
    // to activate live webhook dispatching.
    //
    // const WEBHOOK_URL =
    //   process.env.WEBHOOK_AUTOMATION_URL || "https://your-api.com/webhook";
    // const WEBHOOK_SECRET = process.env.WEBHOOK_AUTOMATION_SECRET || "";
    //
    // const response = await fetch(WEBHOOK_URL, {
    //   method: "POST",
    //   headers: {
    //     "Content-Type": "application/json",
    //     ...(WEBHOOK_SECRET
    //       ? { Authorization: `Bearer ${WEBHOOK_SECRET}` }
    //       : {}),
    //   },
    //   body: JSON.stringify(payload),
    // });
    //
    // if (!response.ok) {
    //   const text = await response.text();
    //   console.error(
    //     `[WebhookHandler] External API responded with ${response.status}:`,
    //     text
    //   );
    //   return { success: false, status: response.status, error: text };
    // }
    //
    // console.log(
    //   `[WebhookHandler] Webhook dispatched successfully (${response.status})`,
    //   payload
    // );
    // return { success: true, status: response.status };
    // ────────────────────────────────────────────────────────────────────────

    // Simulated success while the real API is not yet ready
    console.log(
      "[WebhookHandler] (Simulated) Webhook payload ready — real API call is commented out.",
      JSON.stringify(payload, null, 2)
    );
    return { success: true };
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
