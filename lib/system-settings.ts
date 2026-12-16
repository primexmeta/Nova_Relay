// Branding and webhook settings (the system_settings row). Not a "use server" file: nothing here is an HTTP endpoint.
// Branding is public (the login page and every page's <head> use it); the webhook fields are the owner's only.

import { getDb } from "@/lib/db"

export const DEFAULT_SYSTEM_SETTINGS = {
    company_name: "Nova Relay",
    tagline: "WhatsApp marketing and automation",
    support_email: "",
    logo_url: "",
    favicon_url: "",
    primary_color: "#128C7E",
    secondary_color: "#25D366",
    accent_color: "#25D366",
    webhook_url: "",
    webhook_password: "",
}

export type SystemSettings = typeof DEFAULT_SYSTEM_SETTINGS
export type Branding = Omit<SystemSettings, "webhook_url" | "webhook_password">

/** The whole row, webhook credentials included. Callers must have checked the owner first. */
export async function readSystemSettings(): Promise<SystemSettings> {
    // Branding must never crash the app or a build: on any database error the defaults are used.
    let data, error
    try {
        ;({ data, error } = await getDb().from("system_settings").select("*").single())
    } catch {
        return DEFAULT_SYSTEM_SETTINGS
    }
    if (error) {
        // PGRST116: no settings row yet. Anything else: log it and use the defaults.
        if (error.code !== "PGRST116") {
            console.error(`system settings: falling back to defaults (${error.code ?? "?"}: ${error.message})`)
        }
        return DEFAULT_SYSTEM_SETTINGS
    }
    return (data ?? DEFAULT_SYSTEM_SETTINGS) as SystemSettings
}

/** Branding only: safe to show anyone. */
export async function getBranding(): Promise<Branding> {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { webhook_url, webhook_password, ...branding } = await readSystemSettings()
    return branding
}
