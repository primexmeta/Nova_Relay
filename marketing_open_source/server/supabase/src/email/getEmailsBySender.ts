import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

/**
 * Get all inbox emails from a specific sender address.
 */
export const getEmailsBySender = async (
    fromEmail: string,
    options: { limit?: number; offset?: number } = {}
): Promise<any[]> => {
    const { limit = 50, offset = 0 } = options;

    const { data, error } = await supabase
        .from("inbox_emails")
        .select("*")
        .eq("from_email", fromEmail.toLowerCase())
        .order("received_at", { ascending: false })
        .range(offset, offset + limit - 1);

    if (error) {
        log.error(`Failed to fetch emails from sender ${fromEmail}: ${error.message}`);
        throw new Error(`Failed to fetch emails from sender: ${error.message}`);
    }

    return data ?? [];
};
