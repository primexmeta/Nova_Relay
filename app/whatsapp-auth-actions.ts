"use server"

import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl } from "@/lib/whatsapp-auth"
import { getDb } from "@/lib/db";

/**
 * Make authenticated request to WhatsApp API
 */
// Not exported: an exported function in a "use server" file is a public endpoint, and this one forwards any
// request to the app's own /v1 API. Only the actions below call it, with fixed paths.
async function makeWhatsAppRequest(endpoint: string, options: RequestInit = {}) {
    await requireOwner()
  try {
    const token = await getAuthToken()
    
    if (!token) {
      throw new Error("No authentication token available")
    }

    const url = `${internalApiUrl()}${endpoint}`
    
    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      // the API answers { error, message }; show its plain message (e.g. "WhatsApp is not connected yet")
      const body = await response.json().catch(() => null) as { message?: string } | null
      throw new Error(body?.message || `API request failed: ${response.statusText}`)
    }

    return await response.json()
  } catch (error) {
    console.error("WhatsApp API request error:", error)
    throw error
  }
}

/**
 * Fetch all WhatsApp groups
 */
export async function fetchWhatsAppGroups() {
    await requireOwner()
  try {
    const data = await makeWhatsAppRequest("/v1/groups", {
      method: "GET"
    })

    return {
      success: true,
      groups: data.groups || [],
      count: data.count || 0
    }
  } catch (error) {
    console.error("Failed to fetch WhatsApp groups:", error)
    return {
      success: false,
      groups: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    }
  }
}

/**
 * What the browser needs to open the QR stream: a one-time ticket, good for 60 seconds. An EventSource cannot
 * send headers, so the ticket travels in the URL (/v1/qr/stream?ticket=...); the real token never does.
 */
export async function getWhatsAppStreamAuth(): Promise<{ ticket: string } | null> {
    await requireOwner()
  try {
    const data = await makeWhatsAppRequest("/v1/qr/ticket", { method: "POST", body: "{}" })
    return typeof data?.ticket === "string" ? { ticket: data.ticket } : null
  } catch {
    return null
  }
}

/** Starts the WhatsApp session. Safe to call when it is already running. */
export async function startWhatsAppConnection() {
    await requireOwner()
  try {
    await makeWhatsAppRequest("/v1/whatsapp/connect", { method: "POST", body: "{}" })
    return { success: true as const }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not start WhatsApp" }
  }
}

export interface WhatsAppConnectionRecord {
    phone_number: string | null
    status: string | null
    status_detail: string | null
    last_ready_at: string | null
    created_at: string | null
}

/** The saved connection row (always one): the number, the last known state and when it last connected. */
export async function getWhatsAppConnectionRecord(): Promise<WhatsAppConnectionRecord | null> {
    await requireOwner()
    const { data } = await getDb()
        .from("whatsapp_connections")
        .select("phone_number, status, status_detail, last_ready_at, created_at")
        .limit(1)
        .maybeSingle()
    return (data as WhatsAppConnectionRecord | null) ?? null
}
