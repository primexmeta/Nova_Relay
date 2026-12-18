"use server";

import { requireOwner } from "@/lib/require-user"
import { getDb } from "@/lib/db";
import { setSavedContactAiReply, addSavedContact } from "@/server/data/src/contacts/contacts";
import { listEveryone } from "@/server/data/src/contacts/everyone";
import { setChatAi } from "@/server/data/src/chatAi/chatAi";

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
      ai_paused_until: p.ai_paused_until,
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

// AI Auto Reply on the Contacts page: bot replies for this person's chat (the same rule as the Inbox switch)
export async function toogleOnAiReply(contactId: string, enabled: boolean) {
    await requireOwner()
  let phone: string | null = null;
  if (contactId.startsWith("p:")) phone = contactId.slice(2);
  else {
    const { data } = await getDb().from("whatsapp_contacts").select("phone_number").eq("id", contactId).maybeSingle();
    phone = (data as { phone_number?: string } | null)?.phone_number ?? null;
    if (phone) await setSavedContactAiReply(contactId, enabled);
  }
  if (!phone) return null;
  return setChatAi(phone, enabled);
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
