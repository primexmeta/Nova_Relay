import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface SmsAudience {
    id: string;
    name: string;
    description: string | null;
    created_at: string;
    contacts_count: number;
}

/**
 * List all SMS audiences with contact counts.
 */
export const getSmsAudiences = async (): Promise<SmsAudience[]> => {
    try {
        const { data, error } = await supabase
            .from("sms_audiences")
            .select("id, name, description, created_at, contacts:sms_contacts(count)")
            .order("created_at", { ascending: false });

        if (error) {
            log.error(`Error fetching SMS audiences: ${error.message}`);
            return [];
        }

        return (data ?? []).map((row: any) => ({
            id: row.id,
            name: row.name,
            description: row.description,
            created_at: row.created_at,
            contacts_count:
                Array.isArray(row.contacts) && row.contacts[0]?.count
                    ? Number(row.contacts[0].count)
                    : 0,
        }));
    } catch (error) {
        log.error("Unexpected error in getSmsAudiences");
        return [];
    }
};
