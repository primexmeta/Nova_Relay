import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface ConversationSummaryRow {
    id: string;
    contact_number: string;
    summary: string;
    message_count: number;
    last_summarized_at: string;
    created_at: string;
    updated_at: string;
}

/**
 * Fetches the stored conversation summary for a contact.
 * Returns null if none exists yet (first-ever message).
 */
export const getConversationSummary = async (
    contactNumber: string
): Promise<ConversationSummaryRow | null> => {
    const { data, error } = await supabase
        .from("whatsapp_conversation_summaries")
        .select("*")
        .eq("contact_number", contactNumber)
        .maybeSingle();

    if (error) {
        log.error(`[Summary] Failed to fetch summary for ${contactNumber}: ${error.message}`);
        return null;
    }
    return data ?? null;
};

/**
 * Upserts (insert or update) the conversation summary for a contact.
 */
export const upsertConversationSummary = async (
    contactNumber: string,
    summary: string,
    messageCount: number
): Promise<void> => {
    const { error } = await supabase
        .from("whatsapp_conversation_summaries")
        .upsert(
            {
                contact_number: contactNumber,
                summary,
                message_count: messageCount,
                last_summarized_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
            },
            { onConflict: "contact_number" }
        );

    if (error) {
        log.error(`[Summary] Failed to upsert summary for ${contactNumber}: ${error.message}`);
    }
};
