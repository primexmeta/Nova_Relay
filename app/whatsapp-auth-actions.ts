"use server"

import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl, refreshAuthToken } from "@/lib/whatsapp-auth"
import { getDb } from "@/lib/db";

/**
 * Server action to get WhatsApp auth status
 */
export async function getWhatsAppAuthStatus() {
    await requireOwner()
  try {
    const token = await getAuthToken()
    
    if (!token) {
      return {
        success: false,
        message: "No authentication token available"
      }
    }

    return {
      success: true,
      message: "Authenticated successfully",
      hasToken: true
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Unknown error"
    }
  }
}

/**
 * Server action to manually refresh the auth token
 */
export async function refreshWhatsAppAuth() {
    await requireOwner()
  try {
    const token = await refreshAuthToken()
    
    if (!token) {
      return {
        success: false,
        message: "Failed to refresh authentication token"
      }
    }

    return {
      success: true,
      message: "Token refreshed successfully"
    }
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error ? error.message : "Unknown error"
    }
  }
}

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
 * What the browser needs to open the QR stream: a one-time ticket, good for 60 seconds (F12). An EventSource cannot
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

/** Disconnects the linked number. With `forget`, the saved login is deleted too, so the next connect asks for a QR code. */
export async function stopWhatsAppConnection(forget = false) {
    await requireOwner()
  try {
    await makeWhatsAppRequest("/v1/whatsapp/disconnect", { method: "POST", body: JSON.stringify({ forget }) })
    return { success: true as const }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not disconnect WhatsApp" }
  }
}

export async function getWhatsAppConnectionStatus() {
    await requireOwner()
  try {
    const data = await makeWhatsAppRequest("/v1/whatsapp/status", { method: "GET" })
    return { success: true as const, ...(data as { status: string; ready: boolean; has_qr: boolean; phone_number: string | null; detail: string | null }) }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not reach the worker" }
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
