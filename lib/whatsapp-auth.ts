/**
 * WhatsApp Authentication Service
 * Handles JWT token authentication with on-demand refresh
 */

import { getPhoneSecret } from "@/app/whatsapp-actions";

let authToken: string | null = null;
let tokenGeneratedAt: number | null = null;

interface AuthResponse {
  success: boolean;
  token: string;
  expires_in: string;
  token_type: string;
}

interface AuthCredentials {
  phone_number: string;
  phone_secret: string;
}

// Token validity duration: 29 minutes (1 minute before actual expiry)
const TOKEN_VALIDITY_MS = 29 * 60 * 1000;

/**
 * Check if the current token is still valid
 */
function isTokenValid(): boolean {
  if (!authToken || !tokenGeneratedAt) {
    return false;
  }

  const now = Date.now();
  const tokenAge = now - tokenGeneratedAt;
  
  return tokenAge < TOKEN_VALIDITY_MS;
}

/**
 * Authenticate with WhatsApp API and get JWT token
 */
async function authenticateWhatsApp(): Promise<string | null> {
  try {
    const phone_secret = await getPhoneSecret();
    
    const credentials: AuthCredentials = {
      phone_number: process.env.WHATSAPP_PHONE_NUMBER || "",
      phone_secret: phone_secret,
    };

    if (!credentials.phone_number || !credentials.phone_secret) {
      console.error("WhatsApp credentials not found");
      return null;
    }

    const apiUrl = process.env.NEXT_PUBLIC_WHATSAPP_API_URL || "http://localhost:3001";
    const response = await fetch(`${apiUrl}/v1/auth`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(credentials),
    });

    if (!response.ok) {
      throw new Error(`Authentication failed: ${response.statusText}`);
    }

    const data: AuthResponse = await response.json();

    if (data.success && data.token) {
      authToken = data.token;
      tokenGeneratedAt = Date.now();
      console.log(`[WhatsApp Auth] Successfully authenticated. Token expires in ${data.expires_in}`);
      
      return authToken;
    }

    console.error("Authentication response unsuccessful");
    return null;
  } catch (error) {
    console.error("WhatsApp authentication error:", error);
    return null;
  }
}

/**
 * Ensure a valid token exists, refresh if expired or missing
 */
export async function getAuthToken(): Promise<string | null> {
  // Check if token is valid
  if (isTokenValid()) {
    return authToken;
  }

  // Token is expired or doesn't exist, get a new one
  console.log("[WhatsApp Auth] Token expired or missing, generating new token...");
  return await authenticateWhatsApp();
}

/**
 * Force token refresh
 */
export async function refreshAuthToken(): Promise<string | null> {
  console.log("[WhatsApp Auth] Manual token refresh requested");
  return await authenticateWhatsApp();
}

/**
 * Clear authentication
 */
export function clearAuth() {
  authToken = null;
  tokenGeneratedAt = null;
  console.log("[WhatsApp Auth] Authentication cleared");
}
