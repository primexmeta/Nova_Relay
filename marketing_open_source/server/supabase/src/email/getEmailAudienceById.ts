import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailAudienceDetail {
    id: string;
    name: string;
    description: string | null;
}

/**
 * Get a single email audience by ID from the audiences table.
 * Returns null if not found.
 */
export const getEmailAudienceById = async (id: string): Promise<EmailAudienceDetail | null> => {
    const { data, error } = await supabase
        .from("audiences")
        .select("id, name, description")
        .eq("id", id)
        .limit(1)
        .maybeSingle();

    if (error && error.code !== "PGRST116") {
        log.error(`Failed to fetch email audience ${id}: ${error.message}`);
        throw new Error(`Failed to fetch audience: ${error.message}`);
    }

    return data ?? null;
};
