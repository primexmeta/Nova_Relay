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

    const apiUrl = process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001"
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
