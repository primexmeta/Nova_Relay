"use server";

import { requireOwner } from "@/lib/require-user"
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";

export interface WebhookContact {
  id: number;
  username: string;
  contact_number: string;
  is_active: boolean;
  created_at: string;
}

// Get all webhook contacts
export async function getAllWebhookContacts(): Promise<WebhookContact[]> {
    await requireOwner()
  try {
    const db = getDb();
    const { data, error } = await db
      .from("webhook_contact")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching webhook contacts:", error);
      return [];
    }
    return data || [];
  } catch (error) {
    console.error("Error fetching webhook contacts:", error);
    return [];
  }
}

// Add a new webhook contact
export async function addWebhookContact(payload: {
  username: string;
  contact_number: string;
}): Promise<{ success?: string; error?: string }> {
    await requireOwner()
  try {
    const db = getDb();

    // Check for duplicate contact number
    const { data: existing } = await db
      .from("webhook_contact")
      .select("id")
      .eq("contact_number", payload.contact_number)
      .maybeSingle();

    if (existing) {
      return { error: "A contact with this number already exists." };
    }

    const { error } = await db.from("webhook_contact").insert({
      username: payload.username.trim(),
      contact_number: payload.contact_number.trim(),
    });

    if (error) {
      if (error.code === "23505") {
        return { error: "A contact with this number already exists." };
      }
      return { error: error.message };
    }

    revalidatePath("/whatsapp/webhook-automation");
    return { success: "Contact added successfully." };
  } catch (error) {
    console.error("Error adding webhook contact:", error);
    return { error: "Failed to add contact." };
  }
}

// Update an existing webhook contact
export async function updateWebhookContact(
  id: number,
  payload: { username: string; contact_number: string }
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
  try {
    const db = getDb();

    // Check for duplicate contact number (exclude current record)
    const { data: existing } = await db
      .from("webhook_contact")
      .select("id")
      .eq("contact_number", payload.contact_number)
      .neq("id", id)
      .maybeSingle();

    if (existing) {
      return { error: "A contact with this number already exists." };
    }

    const { error } = await db
      .from("webhook_contact")
      .update({
        username: payload.username.trim(),
        contact_number: payload.contact_number.trim(),
      })
      .eq("id", id);

    if (error) {
      if (error.code === "23505") {
        return { error: "A contact with this number already exists." };
      }
      return { error: error.message };
    }

    revalidatePath("/whatsapp/webhook-automation");
    return { success: "Contact updated successfully." };
  } catch (error) {
    console.error("Error updating webhook contact:", error);
    return { error: "Failed to update contact." };
  }
}

// Delete a webhook contact
export async function deleteWebhookContact(
  id: number
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
  try {
    const db = getDb();
    const { error } = await db
      .from("webhook_contact")
      .delete()
      .eq("id", id);

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/whatsapp/webhook-automation");
    return { success: "Contact deleted successfully." };
  } catch (error) {
    console.error("Error deleting webhook contact:", error);
    return { error: "Failed to delete contact." };
  }
}

// Toggle active/inactive status for a webhook contact
export async function toggleWebhookContactStatus(
  id: number,
  is_active: boolean
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
  try {
    const db = getDb();
    const { error } = await db
      .from("webhook_contact")
      .update({ is_active })
      .eq("id", id);

    if (error) {
      return { error: error.message };
    }

    revalidatePath("/whatsapp/webhook-automation");
    return {
      success: is_active
        ? "Contact activated for webhook automation."
        : "Contact deactivated from webhook automation.",
    };
  } catch (error) {
    console.error("Error toggling webhook contact status:", error);
    return { error: "Failed to update contact status." };
  }
}

// Get active webhook contacts by phone number (used by the incoming message handler)
export async function getActiveWebhookContactByPhone(
  contact_number: string
): Promise<WebhookContact | null> {
    await requireOwner()
  try {
    const db = getDb();
    const { data, error } = await db
      .from("webhook_contact")
      .select("*")
      .eq("contact_number", contact_number)
      .eq("is_active", true)
      .maybeSingle();

    if (error) {
      console.error("Error fetching webhook contact by phone:", error);
      return null;
    }
    return data ?? null;
  } catch (error) {
    console.error("Error fetching webhook contact by phone:", error);
    return null;
  }
}
