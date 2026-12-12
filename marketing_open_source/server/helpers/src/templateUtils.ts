import type { WhatsappContact } from "../../supabase";

/**
 * Replace template variables with contact data
 * Supports {{name}}, {{phone_number}}, and {{company_name}}
 */
export const replaceTemplateVariables = (template: string, contact: WhatsappContact): string => {
    return template
        .replace(/\{\{name\}\}/g, contact.name || "")
        .replace(/\{\{phone_number\}\}/g, contact.phone_number || "")
        .replace(/\{\{company_name\}\}/g, contact.company_name || "");
};

/**
 * Format phone number for WhatsApp
 * Removes + and adds @c.us suffix
 */
export const formatPhoneNumber = (phoneNumber: string): string => {
    // Already a WhatsApp chat ID (contains @) — use as-is
    if (phoneNumber.includes("@")) return phoneNumber;
    return phoneNumber.replace(/\+/g, "") + "@c.us";
};
