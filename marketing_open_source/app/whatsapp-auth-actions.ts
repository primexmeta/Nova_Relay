"use server"

import { getAuthToken, refreshAuthToken } from "@/lib/whatsapp-auth"

/**
 * Server action to get WhatsApp auth status
 */
export async function getWhatsAppAuthStatus() {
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
export async function makeWhatsAppRequest(endpoint: string, options: RequestInit = {}) {
  try {
    const token = await getAuthToken()
    
    if (!token) {
      throw new Error("No authentication token available")
    }

    const apiUrl = process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:3001"
    const url = `${apiUrl}${endpoint}`
    
    const response = await fetch(url, {
      ...options,
      headers: {
        ...options.headers,
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json",
      },
    })

    if (!response.ok) {
      throw new Error(`API request failed: ${response.statusText}`)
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
 * What the browser needs to open this workspace's QR stream: the worker's address and a short-lived token for the
 * signed-in member. (An EventSource cannot send headers, so the token travels in the URL; it is good for minutes.)
 */
export async function getWhatsAppStreamAuth() {
  const token = await getAuthToken()
  if (!token) return null
  return { apiUrl: (process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:3001").replace(/\/+$/, ""), token }
}

/** Starts this workspace's WhatsApp session (admins and up). Safe to call when it is already running. */
export async function startWhatsAppConnection() {
  try {
    await makeWhatsAppRequest("/v1/whatsapp/connect", { method: "POST", body: "{}" })
    return { success: true as const }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not start WhatsApp" }
  }
}

/** Disconnects this workspace's number. With `forget`, the saved login is deleted too, so the next connect asks for a QR code. */
export async function stopWhatsAppConnection(forget = false) {
  try {
    await makeWhatsAppRequest("/v1/whatsapp/disconnect", { method: "POST", body: JSON.stringify({ forget }) })
    return { success: true as const }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not disconnect WhatsApp" }
  }
}

export async function getWhatsAppConnectionStatus() {
  try {
    const data = await makeWhatsAppRequest("/v1/whatsapp/status", { method: "GET" })
    return { success: true as const, ...(data as { status: string; ready: boolean; has_qr: boolean; phone_number: string | null; detail: string | null }) }
  } catch (error) {
    return { success: false as const, message: error instanceof Error ? error.message : "Could not reach the worker" }
  }
}
