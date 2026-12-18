import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { setChatAi } from "../chatAi/chatAi";

// The Contacts page (whatsapp_contacts): saved numbers with a per-contact switch for AI auto-replies.

export interface SavedContactRow {
    id: string;
    audience_id: string;
    phone_number: string;
    name: string | null;
    ai_auto_reply: boolean;
    custom_fields: Record<string, unknown> | null;
    created_at: string;
    updated_at: string;
}

/** Contacts, newest first. search matches name or number. */
export const listSavedContacts = async (
    opts: { audienceId?: string; search?: string; limit?: number; offset?: number } = {}
): Promise<ServiceResult<{ contacts: SavedContactRow[]; total: number }>> => {
    let query = getDb().from("whatsapp_contacts").select("*", { count: "exact" }).order("created_at", { ascending: false });
    if (opts.audienceId) query = query.eq("audience_id", opts.audienceId);
    const search = opts.search?.trim();
    if (search) {
        const term = search.replace(/[%_,()]/g, "");
        query = query.or(`name.ilike.%${term}%,phone_number.ilike.%${term}%`);
    }
    if (opts.limit !== undefined) {
        const offset = opts.offset ?? 0;
        query = query.range(offset, offset + opts.limit - 1);
    }
    const { data, error, count } = await query;
    if (error) return errResult("internal", error.message);
    const contacts = (data ?? []) as SavedContactRow[];
    return okResult({ contacts, total: count ?? contacts.length });
};

export const addSavedContact = async (input: {
    audience_id: string;
    phone_number: string;
    name?: string | null;
    ai_auto_reply?: boolean;
    custom_fields?: Record<string, unknown> | null;
}): Promise<ServiceResult<SavedContactRow>> => {
    if (!input?.audience_id) return errResult("invalid_input", "audience_id is required");
    if (!String(input.phone_number ?? "").trim()) return errResult("invalid_input", "phone_number is required");
    // leave out fields not given, so the column defaults apply (ai_auto_reply is NOT NULL)
    const row = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    const { data, error } = await getDb().from("whatsapp_contacts").insert(row).select().single();
    if (error) {
        if (error.code === "23505") return errResult("conflict", "This number is already saved in that audience");
        if (error.code === "23503") return errResult("not_found", `No audience with id ${input.audience_id}`);
        return errResult("internal", error.message);
    }
    return okResult(data as SavedContactRow);
};

/** Edit a saved contact (name, number, AI reply switch, custom fields). Only the fields given change. */
export const updateSavedContact = async (
    id: string,
    patch: { name?: string | null; phone_number?: string; ai_auto_reply?: boolean; custom_fields?: Record<string, unknown> | null }
): Promise<ServiceResult<SavedContactRow>> => {
    if (!id) return errResult("invalid_input", "contact id is required");
    const values = Object.fromEntries(Object.entries(patch ?? {}).filter(([, v]) => v !== undefined));
    if (Object.keys(values).length === 0) return errResult("invalid_input", "Nothing to change");
    const { data, error } = await getDb().from("whatsapp_contacts").update(values).eq("id", id).select().maybeSingle();
    if (error?.code === "23505") return errResult("conflict", "Another contact in this audience already has this phone number.");
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No contact with id ${id}`);
    // the switch is the person's bot-reply setting everywhere (Inbox, automations), not only this row
    if (values.ai_auto_reply !== undefined) await setChatAi(String((data as SavedContactRow).phone_number), Boolean(values.ai_auto_reply));
    return okResult(data as SavedContactRow);
};

export const setSavedContactAiReply = (id: string, enabled: boolean) => updateSavedContact(id, { ai_auto_reply: Boolean(enabled) });
