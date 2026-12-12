import { randomUUID } from "crypto";
import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailContactInput {
    email: string;
    company_name?: string | null;
    company_url?: string | null;
    phone_number?: string | null;
}

export interface EmailContact {
    id: string;
    email: string;
    audience_id: string;
}

/**
 * Upsert email contacts into the contacts table for a given audience.
 * Uses email+audience_id uniqueness, inserting new or updating existing rows.
 */
export const upsertEmailContacts = async (
    contacts: EmailContactInput[],
    audienceId: string
): Promise<EmailContact[]> => {
    const emails = contacts.map((c) => c.email);

    const { data: existing, error: existingError } = await supabase
        .from("contacts")
        .select("id, email")
        .eq("audience_id", audienceId)
        .in("email", emails);

    if (existingError) {
        log.error(`Failed to read existing email contacts: ${existingError.message}`);
        throw new Error(`Failed to read existing contacts: ${existingError.message}`);
    }

    const existingByEmail = new Map((existing ?? []).map((row: any) => [row.email, row.id]));

    const payload = contacts.map((contact) => ({
        ...contact,
        audience_id: audienceId,
        id: existingByEmail.get(contact.email) ?? randomUUID(),
    }));

    const { data, error } = await supabase
        .from("contacts")
        .upsert(payload)
        .select("id, email, audience_id");

    if (error) {
        log.error(`Failed to upsert email contacts: ${error.message}`);
        throw new Error(`Failed to upsert contacts: ${error.message}`);
    }

    return (data ?? []) as EmailContact[];
};
