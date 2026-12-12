import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface Audience {
    id: string;
    name: string;
    description: string | null;
}

/**
 * Get all audiences from whatsapp_audiences table
 * @returns Array of audiences or empty array
 */
export const getAllAudiences = async (): Promise<Audience[]> => {
    try {
        const { data, error } = await supabase
            .from("whatsapp_audiences")
            .select("id, name, description")
            .order("created_at", { ascending: false });

        if (error) {
            log.error(`Error fetching audiences: ${error.message}`);
            return [];
        }

        return data || [];
    } catch (error) {
        log.error("Unexpected error in getAllAudiences");
        return [];
    }
};
