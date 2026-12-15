"use server";

import type { Db } from "@/lib/db"
import { assertPublicUrl } from "@/lib/safe-fetch";
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/require-user";


// --- System Settings Actions ---

/**
 * Gets system branding settings
 */
const DEFAULT_SYSTEM_SETTINGS = {
  company_name: "Marketing AI",
  tagline: "WhatsApp marketing and automation",
  support_email: "",
  logo_url: "",
  favicon_url: "",
  primary_color: "#128C7E",
  secondary_color: "#25D366",
  accent_color: "#25D366",
  webhook_url: "",
  webhook_password: "",
};

export async function getSystemSettings() {
  // Branding must never crash the app or a build: on any database error the defaults are used.
  const db = getDb();

  let data, error;
  try {
    ({ data, error } = await db.from("system_settings").select("*").single());
  } catch (e) {
    // The database is unreachable: default branding rather than a crash.
    return DEFAULT_SYSTEM_SETTINGS;
  }

  if (error) {
    // No settings row yet (PGRST116), or the DB is briefly unreachable (e.g. PostgREST
    // PGRST002 schema-cache errors during a build) -- defaults either way.
    if (error.code !== "PGRST116") {
      console.error(
        `getSystemSettings: falling back to defaults (${error.code ?? "?"}: ${error.message})`
      );
    }
    return DEFAULT_SYSTEM_SETTINGS;
  }

  return data ?? DEFAULT_SYSTEM_SETTINGS;
}

/**
 * Saves system branding settings
 */
export async function saveSystemSettings(formData: FormData) {
  await requireOwner();
  const db = getDb();

  const companyName = formData.get("company_name") as string;
  const tagline = formData.get("tagline") as string;
  const supportEmail = formData.get("support_email") as string;
  const logoUrl = formData.get("logo_url") as string;
  const faviconUrl = formData.get("favicon_url") as string;
  const primaryColor = formData.get("primary_color") as string;
  const secondaryColor = formData.get("secondary_color") as string;
  const accentColor = formData.get("accent_color") as string;
  const webhookUrl = formData.get("webhook_url") as string;
  if (webhookUrl) {
    // a customer's URL that the server will call: refuse addresses that lead to the server's own network
    try {
      await assertPublicUrl(webhookUrl);
    } catch (e) {
      return { error: `Webhook URL: ${e instanceof Error ? e.message : "not allowed"}` };
    }
  }
  const webhookPassword = formData.get("webhook_password") as string;

  // Validate required fields
  if (!companyName) {
    return { error: "Company name is required." };
  }

  const settingsData = {
    company_name: companyName,
    tagline: tagline || null,
    support_email: supportEmail || null,
    logo_url: logoUrl || null,
    favicon_url: faviconUrl || null,
    primary_color: primaryColor || "#128C7E",
    secondary_color: secondaryColor || "#25D366",
    accent_color: accentColor || "#25D366",
    webhook_url: webhookUrl || null,
    webhook_password: webhookPassword || null,
    updated_at: new Date().toISOString(),
  };

  // Check if settings exist
  const { data: existing } = await db
    .from("system_settings")
    .select("id")
    .single();

  let error;

  if (existing) {
    // Update existing settings
    const result = await db
      .from("system_settings")
      .update(settingsData)
      .eq("id", existing.id);
    error = result.error;
  } else {
    // Insert new settings
    const result = await db.from("system_settings").insert(settingsData);
    error = result.error;
  }

  if (error)
    return { error: `Failed to save system settings: ${error.message}` };

  revalidatePath("/system-settings");
  revalidatePath("/");
  return { success: "System settings saved successfully!" };
}

/**
 * Saves a branding file (logo or favicon) in the files folder
 */
export async function uploadBrandingFile(
  file: File,
  type: "logo" | "favicon",
): Promise<{ url?: string; error?: string }> {
  await requireOwner();
  const db = getDb();

  try {
    // Validate file type
    const allowedTypes = [
      "image/png",
      "image/jpeg",
      "image/jpg",
      "image/svg+xml",
      "image/webp",
    ];
    if (!allowedTypes.includes(file.type)) {
      return {
        error:
          "Invalid file type. Please upload PNG, JPG, SVG, or WebP images.",
      };
    }

    // Validate file size (max 2MB)
    const maxSize = 2 * 1024 * 1024;
    if (file.size > maxSize) {
      return { error: "File size too large. Maximum size is 2MB." };
    }

    // Generate unique filename
    const fileExt = file.name.split(".").pop();
    const fileName = `${type}-${Date.now()}.${fileExt}`;
    const filePath = `${fileName}`;

    // Save to the files folder
    const { error: uploadError } = await db.storage
      .from("branding")
      .upload(filePath, file, {
        cacheControl: "3600",
        upsert: false,
      });

    if (uploadError) {
      return { error: `Failed to upload file: ${uploadError.message}` };
    }

    // Get public URL
    const { data } = db.storage.from("branding").getPublicUrl(filePath);

    return { url: data.publicUrl };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to upload file: ${errorMessage}` };
  }
}

/**
 * Deletes a branding file from the files folder
 */
export async function deleteBrandingFile(
  fileUrl: string,
): Promise<{ success?: string; error?: string }> {
  await requireOwner();
  const db = getDb();

  try {
    // Extract filename from URL
    const urlParts = fileUrl.split("/");
    const fileName = urlParts[urlParts.length - 1];

    const { error } = await db.storage
      .from("branding")
      .remove([fileName]);

    if (error) {
      return { error: `Failed to delete file: ${error.message}` };
    }

    return { success: "File deleted successfully" };
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";
    return { error: `Failed to delete file: ${errorMessage}` };
  }
}
