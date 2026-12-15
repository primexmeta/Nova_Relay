"use server";

// Dashboard actions for webhook contacts. The work is done by the shared service
// (server/data/src/webhook/webhookContacts.ts) that /v1/webhook-contacts and the crm MCP server also use.

import { requireOwner } from "@/lib/require-user"
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache";
import {
  listWebhookContacts,
  addWebhookContact as addService,
  updateWebhookContact as updateService,
  deleteWebhookContact as deleteService,
  type WebhookContact as Contact,
} from "@/server/data/src/webhook/webhookContacts";

export type WebhookContact = Contact;

const PAGE = "/whatsapp/webhook-automation";

// Get all webhook contacts
export async function getAllWebhookContacts(): Promise<WebhookContact[]> {
  await requireOwner()
  const r = await listWebhookContacts();
  if (r.error !== undefined) {
    console.error("Error fetching webhook contacts:", r.message);
    return [];
  }
  return r.data;
}

// Add a new webhook contact
export async function addWebhookContact(payload: {
  username: string;
  contact_number: string;
}): Promise<{ success?: string; error?: string }> {
  await requireOwner()
  const r = await addService(payload);
  if (r.error !== undefined) return { error: r.message };
  revalidatePath(PAGE);
  return { success: "Contact added successfully." };
}

// Update an existing webhook contact
export async function updateWebhookContact(
  id: number,
  payload: { username: string; contact_number: string }
): Promise<{ success?: string; error?: string }> {
  await requireOwner()
  const r = await updateService(id, { username: payload.username, contact_number: payload.contact_number });
  if (r.error !== undefined) return { error: r.message };
  revalidatePath(PAGE);
  return { success: "Contact updated successfully." };
}

// Delete a webhook contact
export async function deleteWebhookContact(
  id: number
): Promise<{ success?: string; error?: string }> {
  await requireOwner()
  const r = await deleteService(id);
  if (r.error !== undefined) return { error: r.message };
  revalidatePath(PAGE);
  return { success: "Contact deleted successfully." };
}

// Toggle active/inactive status for a webhook contact
export async function toggleWebhookContactStatus(
  id: number,
  is_active: boolean
): Promise<{ success?: string; error?: string }> {
  await requireOwner()
  const r = await updateService(id, { is_active });
  if (r.error !== undefined) return { error: r.message };
  revalidatePath(PAGE);
  return {
    success: is_active
      ? "Contact activated for webhook automation."
      : "Contact deactivated from webhook automation.",
  };
}

// Get active webhook contacts by phone number (used by the incoming message handler)
export async function getActiveWebhookContactByPhone(
  contact_number: string
): Promise<WebhookContact | null> {
  await requireOwner()
  const { data, error } = await getDb()
    .from("webhook_contact")
    .select("*")
    .eq("contact_number", contact_number)
    .eq("is_active", true)
    .maybeSingle();
  if (error) {
    console.error("Error fetching webhook contact by phone:", error);
    return null;
  }
  return (data as WebhookContact) ?? null;
}
