import { randomUUID } from "crypto";
import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface SmsContactInput {
    phone_number: string;
    name?: string | null;
    company_name?: string | null;
    source?: string | null;
    custom_fields?: Record<string, any> | null;
}

export interface UpsertedSmsContact {
    id: string;
    phone_number: string;
    audience_id: string;
}

/**
 * Upsert SMS contacts into sms_contacts for a given audience.
 * Uses phone_number + audience_id uniqueness.
 */
export const upsertSmsContacts = async (
    contacts: SmsContactInput[],
    audienceId: string
): Promise<UpsertedSmsContact[]> => {
    const phones = contacts.map((c) => c.phone_number);

    const { data: existing, error: existingError } = await supabase
        .from("sms_contacts")
        .select("id, phone_number")
        .eq("audience_id", audienceId)
        .in("phone_number", phones);

    if (existingError) {
        log.error(`Failed to read existing SMS contacts: ${existingError.message}`);
        throw new Error(`Failed to read existing SMS contacts: ${existingError.message}`);
    }

    const existingByPhone = new Map((existing ?? []).map((row: any) => [row.phone_number, row.id]));

    const payload = contacts.map((contact) => ({
        ...contact,
        audience_id: audienceId,
        id: existingByPhone.get(contact.phone_number) ?? randomUUID(),
    }));

    const { data, error } = await supabase
        .from("sms_contacts")
        .upsert(payload)
        .select("id, phone_number, audience_id");

    if (error) {
        log.error(`Failed to upsert SMS contacts: ${error.message}`);
        throw new Error(`Failed to upsert SMS contacts: ${error.message}`);
    }

    return (data ?? []) as UpsertedSmsContact[];
};
