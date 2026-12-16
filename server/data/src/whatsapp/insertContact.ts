import { addAudienceContacts, type AudienceContactRow } from "../audiences/audiences";

// Older names kept for POST /v1/audience/upload-contacts. They used to write to whatsapp_contacts (the Contacts page
// table, which has no company or subscription columns), so every row failed. They now add to the audience's
// campaign list, whatsapp_audience_contacts, through addAudienceContacts (F1).

export interface InsertContactData {
    phone_number: string;
    name?: string;
    company_name?: string;
    audience_id?: string;
    status?: string;
    subscription_status?: string;
    source?: string;
    custom_fields?: Record<string, unknown>;
}

export type Contact = AudienceContactRow;

export interface InsertContactResult {
    success: boolean;
    contact?: Contact;
    error?: string;
    errorCode?: string;
}

/** Add one contact to its audience. */
export const insertContact = async (data: InsertContactData): Promise<InsertContactResult> => {
    const { success, failed } = await insertMultipleContacts([data]);
    if (success[0]) return { success: true, contact: success[0] };
    return { success: false, error: failed[0]?.error ?? "Failed to insert contact", errorCode: failed[0]?.errorCode ?? "insert_failed" };
};

/** Add contacts to their audiences; each failure is reported per row (bad number, already in this audience...). */
export const insertMultipleContacts = async (
    contacts: InsertContactData[]
): Promise<{ success: Contact[]; failed: { contact: InsertContactData; error: string; errorCode: string }[] }> => {
    const success: Contact[] = [];
    const failed: { contact: InsertContactData; error: string; errorCode: string }[] = [];

    // one call per audience, in the order the audiences first appear
    const byAudience = new Map<string, InsertContactData[]>();
    for (const c of contacts) {
        if (!c.audience_id) {
            failed.push({ contact: c, error: "audience_id is required", errorCode: "invalid_input" });
            continue;
        }
        byAudience.set(c.audience_id, [...(byAudience.get(c.audience_id) ?? []), c]);
    }

    for (const [audienceId, list] of byAudience) {
        const result = await addAudienceContacts(
            audienceId,
            list.map((c) => ({ phone_number: c.phone_number, name: c.name, company_name: c.company_name, custom_fields: c.custom_fields })),
            list[0]?.source || "api_upload",
        );
        if (result.error !== undefined) {
            for (const c of list) failed.push({ contact: c, error: result.message, errorCode: result.error });
            continue;
        }
        success.push(...result.data.success);
        result.data.failed.forEach((f) => {
            const original = list.find((c) => c.phone_number === f.contact.phone_number) ?? { ...f.contact, audience_id: audienceId };
            failed.push({ contact: original, error: f.error, errorCode: f.errorCode });
        });
    }

    return { success, failed };
};
