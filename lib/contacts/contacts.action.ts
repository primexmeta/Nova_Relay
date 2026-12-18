"use server";

import { requireOwner } from "@/lib/require-user"
import { getDb } from "@/lib/db";
import { setSavedContactAiReply, addSavedContact } from "@/server/data/src/contacts/contacts";
import { listEveryone } from "@/server/data/src/contacts/everyone";
import { ensureGeneralAudience } from "@/server/data/src/audiences/general";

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

// The Contacts page: everyone, from the saved contacts and every audience (General included), one row per number
export async function getAllWhatsAppContacts() {
    await requireOwner()
  try {
    const people = await listEveryone();
    return people.map((p) => ({
      id: p.id,
      phone_number: p.phone_number,
      name: p.name,
      created_at: p.created_at ?? undefined,
      ai_auto_reply: p.ai_auto_reply,
      email: p.email,
      company_name: p.company_name,
      audiences: p.audiences.map((a) => a.name),
      subscription_status: p.unsubscribed ? "unsubscribed" : "subscribed",
    }));
  } catch (error) {
    console.error("Error fetching contacts:", error);
    return [];
  }
}

// Toggle AI auto-reply for WhatsApp contact
export async function toogleOnAiReply(contactId: string, enabled: boolean) {
    await requireOwner()
  // someone only in audiences ("p:<digits>"): save them as a contact (under General) with the switch set
  if (contactId.startsWith("p:")) {
    const phone = contactId.slice(2).replace(/\D/g, "");
    const audienceId = await ensureGeneralAudience();
    if (!phone || !audienceId) return null;
    const { data: known } = await getDb().from("whatsapp_audience_contacts").select("name").eq("phone_number", phone).not("name", "is", null).limit(1).maybeSingle();
    const added = await addSavedContact({ audience_id: audienceId, phone_number: phone, name: (known as { name?: string } | null)?.name ?? null, ai_auto_reply: Boolean(enabled) });
    if (added.error !== undefined) {
      console.error("Error saving contact for AI auto-reply:", added.message);
      return null;
    }
    return added.data;
  }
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
