import { z } from "zod";

// Schema for WhatsApp audience data
export const insertWhatsAppAudienceSchema = z.object({
  audience_id: z.string().uuid("Invalid audience ID"),
  phone_number: z.string().min(1, "Phone number is required"),
  name: z.string().optional().nullable(),
  ai_auto_reply: z.boolean().default(false),
  custom_fields: z.record(z.string(), z.any()).optional().nullable(),
});

export type InsertWhatsAppAudience = z.infer<typeof insertWhatsAppAudienceSchema>;

// Schema for Email audience data
export const insertEmailAudienceSchema = z.object({
  audience_id: z.string().uuid("Invalid audience ID"),
  email: z.string().email("Invalid email address"),
  name: z.string().optional().nullable(),
  ai_auto_reply: z.boolean().default(false),
  custom_fields: z.record(z.string(), z.any()).optional().nullable(),
});

export type InsertEmailAudience = z.infer<typeof insertEmailAudienceSchema>;

// Schema for general audience data
export const insertAudienceSchema = z.object({
  name: z.string().min(1, "Audience name is required"),
  description: z.string().optional().nullable(),
});

export type InsertAudience = z.infer<typeof insertAudienceSchema>;

/**
 * TODO: Define the structure of lead extractor response data
 * The lead extractor will return data in a specific format that needs to be mapped
 * to these schemas. Once the lead extractor API is finalized, update this comment
 * with the expected response structure.
 * 
 * Expected fields from lead extractor (example structure):
 * {
 *   leads: [
 *     {
 *       platform: "whatsapp" | "email" | "sms" | "instagram",
 *       contact_info: string, // phone_number for whatsapp, email for email
 *       name?: string,
 *       custom_data?: Record<string, any>
 *     }
 *   ]
 * }
 */
export const leadExtractorResponseSchema = z.object({
  leads: z.array(
    z.object({
      platform: z.enum(["whatsapp", "email", "sms", "instagram"]),
      contact_info: z.string(),
      name: z.string().optional().nullable(),
      custom_data: z.record(z.string(), z.any()).optional().nullable(),
      // Add more fields as the lead extractor response structure is defined
    })
  ),
});

export type LeadExtractorResponse = z.infer<typeof leadExtractorResponseSchema>;
