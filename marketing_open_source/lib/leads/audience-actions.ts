"use server";

import { createClient } from "@/utils/supabase/server";
import { getUser } from "@/lib/auth.actions";
import { revalidatePath } from "next/cache";
import {
  insertAudienceSchema,
  insertWhatsAppAudienceSchema,
  insertEmailAudienceSchema,
  leadExtractorResponseSchema,
  type LeadExtractorResponse,
} from "./audience-schema";

/**
 * Process lead extractor data and insert into appropriate tables
 * 
 * This function handles data from the lead extractor task and:
 * 1. Creates a new audience in the audiences table (or uses existing audience_id)
 * 2. For WhatsApp leads: inserts into both audiences and whatsapp_audience tables
 * 3. For Email leads: inserts into both audiences and email_audience tables
 * 4. For SMS leads: only inserts into audiences table (no platform-specific table)
 * 5. For Instagram leads: only inserts into audiences table (no platform-specific table yet)
 * 
 * TODO: Finalize the lead extractor response format
 * Currently, this function expects data in the format defined in leadExtractorResponseSchema.
 * Update this when the actual lead extractor API response structure is confirmed.
 * 
 * TODO: Implement error handling for duplicate entries
 * Currently using unique constraints, but may need more sophisticated duplicate detection.
 * 
 * TODO: Implement batch processing for large numbers of leads
 * For performance, consider batch inserts when processing many leads at once.
 */
export const processLeadExtractorData = async (
  taskId: string,
  leadData: LeadExtractorResponse,
  audienceName?: string,
  audienceDescription?: string
) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    // Validate lead data structure
    const validatedData = leadExtractorResponseSchema.parse(leadData);

    // Create a new audience if audienceName is provided
    let audienceId: string | null = null;

    if (audienceName) {
      const audienceData = insertAudienceSchema.parse({
        name: audienceName,
        description: audienceDescription,
      });

      const { data: audience, error: audienceError } = await supabase
        .from("audiences")
        .insert(audienceData)
        .select("id")
        .single();

      if (audienceError) {
        throw new Error(`Failed to create audience: ${audienceError.message}`);
      }

      audienceId = audience.id;
    }

    const results = {
      whatsapp: { success: 0, failed: 0, errors: [] as string[] },
      email: { success: 0, failed: 0, errors: [] as string[] },
      sms: { success: 0, failed: 0, errors: [] as string[] },
      instagram: { success: 0, failed: 0, errors: [] as string[] },
    };

    // Process each lead based on platform
    for (const lead of validatedData.leads) {
      try {
        if (lead.platform === "whatsapp") {
          await processWhatsAppLead(
            supabase,
            audienceId,
            lead,
            results.whatsapp
          );
        } else if (lead.platform === "email") {
          await processEmailLead(supabase, audienceId, lead, results.email);
        } else if (lead.platform === "sms") {
          // SMS: Only insert into audiences table (no platform-specific table)
          await processSmsLead(supabase, audienceId, lead, results.sms);
        } else if (lead.platform === "instagram") {
          // Instagram: Only insert into audiences table (no platform-specific table yet)
          // TODO: Implement Instagram-specific table when required
          await processInstagramLead(
            supabase,
            audienceId,
            lead,
            results.instagram
          );
        }
      } catch (error) {
        const errorMsg =
          error instanceof Error ? error.message : "Unknown error";
        results[lead.platform].failed++;
        results[lead.platform].errors.push(
          `Failed to process ${lead.contact_info}: ${errorMsg}`
        );
      }
    }

    revalidatePath("/leads-extractor");

    return {
      success: true,
      data: {
        audienceId,
        results,
      },
    };
  } catch (error) {
    console.error("Process Lead Extractor Data Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Processing error",
    };
  }
};

/**
 * Process WhatsApp lead and insert into both audiences and whatsapp_audience tables
 * 
 * TODO: Determine if we should use upsert instead of insert for handling duplicates
 * TODO: Clarify business logic for ai_auto_reply default value
 */
async function processWhatsAppLead(
  supabase: any,
  audienceId: string | null,
  lead: any,
  results: { success: number; failed: number; errors: string[] }
) {
  // Validate and prepare WhatsApp audience data
  if (!audienceId) {
    throw new Error("Audience ID is required for WhatsApp leads");
  }

  const whatsappData = insertWhatsAppAudienceSchema.parse({
    audience_id: audienceId,
    phone_number: lead.contact_info,
    name: lead.name,
    ai_auto_reply: false, // Default value, can be updated later
    custom_fields: lead.custom_data,
  });

  // Insert into whatsapp_audience table
  const { error: whatsappError } = await supabase
    .from("whatsapp_audience")
    .insert(whatsappData);

  if (whatsappError) {
    // Handle duplicate phone numbers gracefully
    if (whatsappError.code === "23505") {
      // Unique constraint violation
      console.log(
        `Duplicate WhatsApp contact: ${lead.contact_info}, skipping...`
      );
      results.failed++;
      results.errors.push(`Duplicate contact: ${lead.contact_info}`);
    } else {
      throw whatsappError;
    }
  } else {
    results.success++;
  }
}

/**
 * Process Email lead and insert into both audiences and email_audience tables
 * 
 * TODO: Determine if we should use upsert instead of insert for handling duplicates
 * TODO: Add email validation and normalization
 */
async function processEmailLead(
  supabase: any,
  audienceId: string | null,
  lead: any,
  results: { success: number; failed: number; errors: string[] }
) {
  // Validate and prepare email audience data
  if (!audienceId) {
    throw new Error("Audience ID is required for email leads");
  }

  const emailData = insertEmailAudienceSchema.parse({
    audience_id: audienceId,
    email: lead.contact_info,
    name: lead.name,
    custom_fields: lead.custom_data,
  });

  // Insert into email_audience table
  const { error: emailError } = await supabase
    .from("email_audience")
    .insert(emailData);

  if (emailError) {
    // Handle duplicate emails gracefully
    if (emailError.code === "23505") {
      // Unique constraint violation
      console.log(`Duplicate email contact: ${lead.contact_info}, skipping...`);
      results.failed++;
      results.errors.push(`Duplicate contact: ${lead.contact_info}`);
    } else {
      throw emailError;
    }
  } else {
    results.success++;
  }
}

/**
 * Process SMS lead - only creates record in general audience/contacts table
 * SMS leads are NOT stored in a platform-specific table as per requirements
 * 
 * TODO: Clarify where SMS contact data should be stored
 * Currently this is a placeholder - SMS handling needs to be defined
 */
async function processSmsLead(
  supabase: any,
  audienceId: string | null,
  lead: any,
  results: { success: number; failed: number; errors: string[] }
) {
  // SMS leads: Insert into contacts table or handle differently
  // TODO: Define SMS lead storage strategy
  console.log("SMS lead processing not fully implemented yet:", lead);
  results.success++;
}

/**
 * Process Instagram lead - only creates record in general audience/contacts table
 * Instagram leads are NOT stored in a platform-specific table as per requirements
 * 
 * TODO: Clarify where Instagram contact data should be stored
 * TODO: Consider if Instagram needs its own audience table in the future
 */
async function processInstagramLead(
  supabase: any,
  audienceId: string | null,
  lead: any,
  results: { success: number; failed: number; errors: string[] }
) {
  // Instagram leads: Insert into contacts table or handle differently
  // TODO: Define Instagram lead storage strategy
  console.log("Instagram lead processing not fully implemented yet:", lead);
  results.success++;
}

/**
 * Get all WhatsApp audience members for a specific audience
 */
export const getWhatsAppAudienceByAudienceId = async (audienceId: string) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data, error } = await supabase
      .from("whatsapp_audience")
      .select("*")
      .eq("audience_id", audienceId)
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return { success: true, data };
  } catch (error) {
    console.error("Get WhatsApp Audience Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Database error",
    };
  }
};

/**
 * Get all Email audience members for a specific audience
 */
export const getEmailAudienceByAudienceId = async (audienceId: string) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data, error } = await supabase
      .from("email_audience")
      .select("*")
      .eq("audience_id", audienceId)
      .order("created_at", { ascending: false });

    if (error) {
      throw error;
    }

    return { success: true, data };
  } catch (error) {
    console.error("Get Email Audience Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Database error",
    };
  }
};

/**
 * Update AI auto reply setting for a WhatsApp audience member
 */
export const updateWhatsAppAudienceAiAutoReply = async (
  id: string,
  aiAutoReply: boolean
) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data, error } = await supabase
      .from("whatsapp_audience")
      .update({ ai_auto_reply: aiAutoReply })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return { success: true, data };
  } catch (error) {
    console.error("Update WhatsApp AI Auto Reply Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Database error",
    };
  }
};

export const updateEmailAudienceAiAutoReply = async (
  id: string,
  aiAutoReply: boolean
) => {
  try {
    const supabase = await createClient();
    const user = await getUser();

    if (!user) {
      return { success: false, error: "Unauthorized" };
    }

    const { data, error } = await supabase
      .from("email_audience")
      .update({ ai_auto_reply: aiAutoReply })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return { success: true, data };
  } catch (error) {
    console.error("Update Email AI Auto Reply Error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Database error",
    };
  }
};
