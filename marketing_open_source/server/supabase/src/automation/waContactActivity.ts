import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface ContactLastInbound {
    chat_id: string;
    last_inbound_at: string;
}

/** Contacts whose last inbound WhatsApp message is older than `before` -- from the
 * wa_contact_last_inbound view (one row per contact, grouped server-side). */
export const getDormantContacts = async (before: string, limit = 200): Promise<ContactLastInbound[]> => {
    const { data, error } = await supabase
        .from("wa_contact_last_inbound")
        .select("chat_id, last_inbound_at")
        .lt("last_inbound_at", before)
        .order("last_inbound_at", { ascending: true })
        .limit(limit);
    if (error) {
        log.error(`Failed to fetch dormant contacts: ${error.message}`);
        return [];
    }
    return (data ?? []) as ContactLastInbound[];
};
