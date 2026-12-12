import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface InsertContactData {
    phone_number: string;
    name?: string;
    company_name?: string;
    audience_id?: string;
    status?: string;
    subscription_status?: string;
    source?: string;
    custom_fields?: Record<string, any>;
}

export interface Contact {
    id: string;
    phone_number: string;
    name: string | null;
    company_name: string | null;
    status: string | null;
    custom_fields: Record<string, any> | null;
    created_at: string;
    audience_id: string | null;
    subscription_status: string;
    source: string | null;
}

export interface InsertContactResult {
    success: boolean;
    contact?: Contact;
    error?: string;
    errorCode?: string;
}

/**
 * Insert a contact into whatsapp_contacts table
 * @param data - Contact data to insert
 * @returns Result object with success status and data/error
 */
export const insertContact = async (
    data: InsertContactData
): Promise<InsertContactResult> => {
    try {
        const { data: insertedData, error } = await supabase
            .from("whatsapp_contacts")
            .insert({
                phone_number: data.phone_number,
                name: data.name || null,
                company_name: data.company_name || null,
                audience_id: data.audience_id || null,
                status: data.status || "new",
                subscription_status: data.subscription_status || "subscribed",
                source: data.source || null,
                custom_fields: data.custom_fields || null,
            })
            .select()
            .single();

        if (error) {
            // Check for duplicate contact error
            if (error.code === "23505" || error.message.includes("duplicate key")) {
                log.warning(`Duplicate contact: ${data.phone_number}`);
                return {
                    success: false,
                    error: "Contact already exists in this audience",
                    errorCode: "duplicate_contact_found"
                };
            }
            
            log.error(`Error inserting contact: ${error.message}`);
            return {
                success: false,
                error: error.message,
                errorCode: "insert_failed"
            };
        }

        return {
            success: true,
            contact: insertedData
        };
    } catch (error) {
        log.error("Unexpected error in insertContact");
        return {
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
            errorCode: "unexpected_error"
        };
    }
};

/**
 * Insert multiple contacts into whatsapp_contacts table
 * @param contacts - Array of contact data to insert
 * @returns Array of inserted contacts and failed contacts with detailed errors
 */
export const insertMultipleContacts = async (
    contacts: InsertContactData[]
): Promise<{ success: Contact[]; failed: { contact: InsertContactData; error: string; errorCode: string }[] }> => {
    const success: Contact[] = [];
    const failed: { contact: InsertContactData; error: string; errorCode: string }[] = [];

    for (const contact of contacts) {
        const result = await insertContact(contact);
        if (result.success && result.contact) {
            success.push(result.contact);
        } else {
            failed.push({
                contact,
                error: result.error || "Failed to insert contact",
                errorCode: result.errorCode || "unknown_error"
            });
        }
    }

    return { success, failed };
};
