"use server";

import { requireOwner } from "@/lib/require-user"
import { getDb } from "@/lib/db";
import { listSavedContacts, setSavedContactAiReply, addSavedContact } from "@/server/data/src/contacts/contacts";

// Interfaces for WhatsAppContact
export interface WhatsAppContact {
  id?: string;
  audience_id: string;
  phone_number: string;
  name?: string | null;
  ai_auto_reply?: boolean;
  custom_fields?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
}

// Get all contact audiences (group audiences hold WhatsApp groups, not phone contacts)
export async function getAllAudienceData() {
    await requireOwner()
  try {
    const db = getDb();
    const { data, error } = await db
      .from("whatsapp_audiences")
      .select("*")
      .eq("is_group", false)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching audience data:", error);
      return [];
    }
    return data || [];
  } catch (error) {
    console.error("Error fetching audience data:", error);
    return [];
  }
}

// Get all WhatsApp contacts (logic shared with /v1/contacts and the crm MCP tools)
export async function getAllWhatsAppContacts() {
    await requireOwner()
  const result = await listSavedContacts();
  if (result.error !== undefined) {
    console.error("Error fetching WhatsApp contacts:", result.message);
    return [];
  }
  return result.data.contacts;
}

// Toggle AI auto-reply for WhatsApp contact
export async function toogleOnAiReply(contactId: string, enabled: boolean) {
    await requireOwner()
  const result = await setSavedContactAiReply(contactId, enabled);
  if (result.error !== undefined) {
    console.error("Error updating AI auto-reply setting:", result.message);
    return null;
  }
  return result.data;
}

// Add WhatsApp Contact
export async function addWhatsAppContact(
  contact: Omit<WhatsAppContact, "id" | "created_at" | "updated_at">,
) {
    await requireOwner()
  const result = await addSavedContact(contact);
  if (result.error !== undefined) {
    console.error("Error adding WhatsApp contact:", result.message);
    return { success: false, error: result.message };
  }
  return { success: true, data: result.data };
}
