"use server";

import { createClient } from "@/utils/supabase/server";

// Interfaces for EmailAudienceContact
export interface EmailAudienceContact {
  id?: string;
  audience_id: string; 
  email: string;
  name?: string | null;
  ai_auto_reply?: boolean;
  custom_fields?: Record<string, any> | null;
  created_at?: string;
  updated_at?: string;
}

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

// Get all audience data
export async function getAllAudienceData() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("audiences").select("*");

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

// Get all Email contacts
export async function getAllEmailContacts() {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("email_audience_contacts")
      .select("*");

    if (error) {
      console.error("Error fetching Email contacts:", error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error("Error fetching Email contacts:", error);
    return [];
  }
}

// Toggle AI auto-reply for Email contact
export async function toogleOnEmailAiReply(
  contactId: string,
  enabled: boolean,
) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("email_audience_contacts")
      .update({ ai_auto_reply: enabled })
      .eq("id", contactId);

    if (error) {
      console.error("Error updating Email AI auto-reply setting:", error);
      return null;
    }

    return data || null;
  } catch (error) {
    console.error("Error updating Email AI auto-reply setting:", error);
    return null;
  }
}

// Add Email Contact
export async function addEmailContact(
  contact: Omit<EmailAudienceContact, "id" | "created_at" | "updated_at">,
) {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("email_audience_contacts")
      .insert(contact)
      .select()
      .single();

    if (error) {
      console.error("Error adding Email contact:", error);
      return { success: false, error: error.message };
    }

    return { success: true, data };
  } catch (error) {
    console.error("Error adding Email contact:", error);
    return { success: false, error: "Failed to add Email contact" };
  }
}
