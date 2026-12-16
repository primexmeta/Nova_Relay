import { db } from "../../../config";
import { log } from "../../../config";

export interface WaLead {
    id: string;
    chat_id: string;
    contact_name: string | null;
    name: string | null;
    email: string | null;
    company: string | null;
    need: string | null;
    status: "new" | "qualified" | "contacted" | "won" | "lost";
    last_excerpt: string | null;
    followup_sent_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface ExtractedLeadFields {
    name?: string | null;
    email?: string | null;
    company?: string | null;
    need?: string | null;
}

/**
 * Merges newly-extracted fields into the chat's lead row (creating it on first contact).
 * Never overwrites a known field with null/empty -- the record only ever fills in.
 */
export const upsertLeadFields = async (
    chatId: string,
    contactName: string | null,
    fields: ExtractedLeadFields,
    excerpt: string
): Promise<void> => {
    try {
        const { data: existing } = await db.from("wa_leads").select("name, email, company, need").eq("chat_id", chatId).maybeSingle();
        const merged = {
            chat_id: chatId,
            contact_name: contactName,
            name: fields.name?.trim() || existing?.name || null,
            email: fields.email?.trim() || existing?.email || null,
            company: fields.company?.trim() || existing?.company || null,
            need: fields.need?.trim() || existing?.need || null,
            last_excerpt: excerpt.slice(0, 500),
            updated_at: new Date().toISOString(),
        };
        const { error } = await db.from("wa_leads").upsert(merged, { onConflict: "chat_id" });
        if (error) log.error(`Failed to upsert wa_leads for ${chatId}: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in upsertLeadFields: ${err instanceof Error ? err.message : String(err)}`);
    }
};

export const getLeads = async (limit = 50): Promise<WaLead[]> => {
    const { data, error } = await db.from("wa_leads").select("*").order("updated_at", { ascending: false }).limit(limit);
    if (error) {
        log.error(`Failed to fetch wa_leads: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaLead[];
};

/** Still-"new" leads that have gone quiet past the cutoff and haven't had the one-shot nudge yet. */
export const getLeadsDueForFollowup = async (updatedBeforeIso: string): Promise<WaLead[]> => {
    const { data, error } = await db
        .from("wa_leads")
        .select("*")
        .eq("status", "new")
        .is("followup_sent_at", null)
        .lt("updated_at", updatedBeforeIso)
        .order("updated_at", { ascending: true })
        .limit(50);
    if (error) {
        log.error(`Failed to fetch leads due for follow-up: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaLead[];
};

export const markLeadFollowupSent = async (id: string): Promise<void> => {
    const { error } = await db.from("wa_leads").update({ followup_sent_at: new Date().toISOString() }).eq("id", id);
    if (error) log.error(`Failed to mark lead ${id} followed up: ${error.message}`);
};
