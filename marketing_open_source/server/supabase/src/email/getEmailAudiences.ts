import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailAudience {
    id: string;
    name: string;
    description: string | null;
    created_at: string;
    contacts_count: number;
}

/**
 * List all email audiences from the audiences table, including contact count.
 */
export const getEmailAudiences = async (): Promise<EmailAudience[]> => {
    const { data, error } = await supabase
        .from("audiences")
        .select("id, name, description, created_at, contacts:contacts(count)")
        .order("created_at", { ascending: true });

    if (error) {
        log.error(`Failed to list email audiences: ${error.message}`);
        throw new Error(`Failed to list email audiences: ${error.message}`);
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
};
