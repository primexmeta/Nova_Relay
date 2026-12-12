"use server";

import { requireOwner } from "@/lib/require-user"
import { createClient } from "@/utils/supabase/server";

// Interfaces for WhatsAppContact
export interface WhatsAppContact {
  id?: string;
  audience_id: string;
  phone_number: string;
  name?: string | null;
  ai_auto_reply?: boolean;
  custom_fields?: Record<string, any> | null;
  created_at?: string;
  updated_at?: string;
}

// Get all contact audiences (group audiences hold WhatsApp groups, not phone contacts)
export async function getAllAudienceData() {
    await requireOwner()
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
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

// Get all WhatsApp contacts
export async function getAllWhatsAppContacts() {
    await requireOwner()
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("whatsapp_contacts")
      .select("*");

    if (error) {
      console.error("Error fetching WhatsApp contacts:", error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error("Error fetching WhatsApp contacts:", error);
    return [];
  }
}

// Toggle AI auto-reply for WhatsApp contact
export async function toogleOnAiReply(contactId: string, enabled: boolean) {
    await requireOwner()
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("whatsapp_contacts")
      .update({ ai_auto_reply: enabled })
      .eq("id", contactId);

    if (error) {
      console.error("Error updating AI auto-reply setting:", error);
      return null;
    }

    return data || null;
  } catch (error) {
    console.error("Error updating AI auto-reply setting:", error);
    return null;
  }
}

// Add WhatsApp Contact
export async function addWhatsAppContact(
  contact: Omit<WhatsAppContact, "id" | "created_at" | "updated_at">,
) {
    await requireOwner()
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("whatsapp_contacts")
      .insert(contact)
      .select()
      .single();

    if (error) {
      console.error("Error adding WhatsApp contact:", error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error adding WhatsApp contact:", error);
    return { success: false, error: "Failed to add WhatsApp contact" };
  }
}
