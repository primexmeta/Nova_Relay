import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailConversationSummaryRow {
    id: string;
    contact_email: string;
    summary: string;
    email_count: number;
    last_summarized_at: string;
    created_at: string;
    updated_at: string;
}

/**
 * Fetches the stored email conversation summary for a contact.
 * Returns null if none exists yet (first-ever email from this sender).
 */
export const getEmailConversationSummary = async (
    contactEmail: string
): Promise<EmailConversationSummaryRow | null> => {
    const { data, error } = await supabase
        .from("email_conversation_summaries")
        .select("*")
        .eq("contact_email", contactEmail.toLowerCase())
        .maybeSingle();

    if (error) {
        log.error(`[EmailSummary] Failed to fetch summary for ${contactEmail}: ${error.message}`);
        return null;
    }
    return data ?? null;
};

/**
 * Upserts (insert or update) the email conversation summary for a contact.
 */
export const upsertEmailConversationSummary = async (
    contactEmail: string,
    summary: string,
    emailCount: number
): Promise<void> => {
    const { error } = await supabase
        .from("email_conversation_summaries")
        .upsert(
            {
                contact_email: contactEmail.toLowerCase(),
                summary,
                email_count: emailCount,
                last_summarized_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            { onConflict: "contact_email" }
        );

    if (error) {
        log.error(`[EmailSummary] Failed to upsert summary for ${contactEmail}: ${error.message}`);
    }
};
