import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { log } from "../../../config/src/logger";

// Audiences (whatsapp_audiences), their phone contacts (whatsapp_audience_contacts) and their linked WhatsApp groups
// (whatsapp_groups). Shared by the dashboard actions, /v1/audience and the crm MCP tools.

export interface AudienceRow {
    id: string;
    name: string;
    description: string | null;
    is_group: boolean;
    /** the General audience: everyone on this WhatsApp, kept filled by the app; it cannot be deleted */
    is_default?: boolean;
    created_at: string;
}

export interface AudienceWithCount extends AudienceRow {
    /** phone contacts for a contact audience, linked groups for a group audience */
    contact_count: number;
}

export interface AudienceContactRow {
    id: string;
    audience_id: string | null;
    phone_number: string;
    name: string | null;
    company_name: string | null;
    status: string | null;
    subscription_status: string;
    source: string | null;
    custom_fields: Record<string, unknown> | null;
    created_at: string;
}

export interface AudienceGroupRow {
    id: number;
    group_id: string;
    group_name: string | null;
}

/** E.164-ish: optional +, 8-15 digits, no leading 0. */
export const PHONE_REGEX = /^\+?[1-9]\d{7,14}$/;

/** "+1 (415) 555-0100" -> "14155550100"; null when what is left is not a phone number with country code. */
export const normalizePhone = (raw: string): string | null => {
    const digits = String(raw ?? "").replace(/[\s().\-+]/g, "");
    return PHONE_REGEX.test(digits) ? digits : null;
};

const db = () => getDb();
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The audience row, or not_found. */
export const getAudience = async (id: string): Promise<ServiceResult<AudienceRow>> => {
    if (!id) return errResult("invalid_input", "audience id is required");
    const { data, error } = await db().from("whatsapp_audiences").select("*").eq("id", id).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No audience with id ${id}`);
    return okResult(data as AudienceRow);
};

/** Every audience, newest first. withCounts adds contact_count (and is cheap: one count query per audience). */
export const listAudiences = async (opts: { withCounts?: boolean } = {}): Promise<ServiceResult<AudienceWithCount[]>> => {
    const { data, error } = await db().from("whatsapp_audiences").select("*").order("created_at", { ascending: false });
    if (error) return errResult("internal", error.message);
    // General first, then newest first
    const rows = ((data ?? []) as AudienceRow[])
        .map((a) => ({ ...a, is_default: Boolean(a.is_default) }))
        .sort((a, b) => Number(b.is_default) - Number(a.is_default));
    if (!opts.withCounts) return okResult(rows.map((a) => ({ ...a, is_group: Boolean(a.is_group), contact_count: 0 })));
    const out: AudienceWithCount[] = [];
    for (const a of rows) {
        const table = a.is_group ? "whatsapp_groups" : "whatsapp_audience_contacts";
        const { count, error: countError } = await db().from(table).select("id", { count: "exact", head: true }).eq("audience_id", a.id);
        if (countError) return errResult("internal", countError.message);
        out.push({ ...a, is_group: Boolean(a.is_group), contact_count: count ?? 0 });
    }
    return okResult(out);
};

export const createAudience = async (input: { name: string; description?: string | null; is_group?: boolean }): Promise<ServiceResult<AudienceRow>> => {
    const name = String(input.name ?? "").trim();
    if (!name) return errResult("invalid_input", "name is required");
    const { data, error } = await db()
        .from("whatsapp_audiences")
        .insert({ name, description: input.description ?? null, is_group: Boolean(input.is_group) })
        .select()
        .single();
    if (error) return errResult("internal", error.message);
    return okResult(data as AudienceRow);
};

/** Deletes the audience; its contacts and linked groups go with it (cascade). Campaigns keep running without it. */
export const deleteAudience = async (id: string): Promise<ServiceResult<{ id: string; deleted: true }>> => {
    const found = await getAudience(id);
    if (found.error !== undefined) return found;
    if (found.data.is_default) return errResult("invalid_input", "General is the default audience and cannot be deleted. You can remove people from it.");
    const { error } = await db().from("whatsapp_audiences").delete().eq("id", id);
    if (error) return errResult("internal", error.message);
    return okResult({ id, deleted: true });
};

// ── contacts ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Contacts of one audience (or all), newest first. limit/offset page through them; total is the full count. */
export const listAudienceContacts = async (
    opts: { audienceId?: string; limit?: number; offset?: number; subscription?: "subscribed" | "unsubscribed" } = {}
): Promise<ServiceResult<{ contacts: AudienceContactRow[]; total: number }>> => {
    let query = db().from("whatsapp_audience_contacts").select("*", { count: "exact" }).order("created_at", { ascending: false });
    if (opts.audienceId) query = query.eq("audience_id", opts.audienceId);
    if (opts.subscription) query = query.eq("subscription_status", opts.subscription);
    if (opts.limit !== undefined) {
        const offset = opts.offset ?? 0;
        query = query.range(offset, offset + opts.limit - 1);
    }
    const { data, error, count } = await query;
    if (error) return errResult("internal", error.message);
    const contacts = (data ?? []) as AudienceContactRow[];
    return okResult({ contacts, total: count ?? contacts.length });
};

/** The audience and one page of its contacts. */
export const getAudienceWithContacts = async (
    id: string,
    opts: { limit?: number; offset?: number } = {}
): Promise<ServiceResult<{ audience: AudienceWithCount; contacts: AudienceContactRow[]; total: number; limit: number; offset: number }>> => {
    const found = await getAudience(id);
    if (found.error !== undefined) return found;
    const limit = opts.limit ?? 100;
    const offset = opts.offset ?? 0;
    const page = await listAudienceContacts({ audienceId: id, limit, offset });
    if (page.error !== undefined) return page;
    let count = page.data.total;
    if (found.data.is_group) {
        const g = await db().from("whatsapp_groups").select("id", { count: "exact", head: true }).eq("audience_id", id);
        if (g.error) return errResult("internal", g.error.message);
        count = g.count ?? 0;
    }
    return okResult({
        audience: { ...found.data, is_group: Boolean(found.data.is_group), contact_count: count },
        contacts: page.data.contacts,
        total: page.data.total,
        limit,
        offset,
    });
};

/** One contact added by hand (dashboard form). A number can be in an audience once. */
export const createAudienceContact = async (input: {
    phone_number: string;
    name?: string | null;
    company_name?: string | null;
    audience_id?: string | null;
}): Promise<ServiceResult<AudienceContactRow>> => {
    // spaces, dashes and brackets are fine to type, but WhatsApp needs the bare digits
    const phone = normalizePhone(input.phone_number);
    if (!phone) return errResult("invalid_input", "Enter the phone number with its country code, e.g. +14155550100.");
    const { data, error } = await db()
        .from("whatsapp_audience_contacts")
        .insert({
            phone_number: phone,
            name: input.name || null,
            company_name: input.company_name || null,
            audience_id: input.audience_id || null,
        })
        .select()
        .single();
    if (error?.code === "23505") return errResult("conflict", "This phone number is already in this audience.");
    if (error) return errResult("internal", error.message);
    return okResult(data as AudienceContactRow);
};

/**
 * CSV import (dashboard): de-duplicates by phone number, then upserts into this audience. A number already here is
 * updated; one in another audience stays there and is added here too.
 */
export const importAudienceContacts = async (
    audienceId: string,
    contacts: Array<{ phone_number: string; name?: string; company_name?: string; source?: string }>
): Promise<ServiceResult<{ contacts: AudienceContactRow[]; duplicates_removed: number; invalid_removed: number }>> => {
    // numbers are stored as bare digits; rows whose number is not a phone number are left out and counted
    const unique = new Map<string, (typeof contacts)[number]>();
    let invalid = 0;
    for (const c of contacts) {
        const phone = normalizePhone(c.phone_number);
        if (!phone) { invalid++; continue; }
        if (!unique.has(phone)) unique.set(phone, { ...c, phone_number: phone });
    }
    if (!unique.size) return errResult("invalid_input", "No valid phone numbers to import. Numbers need their country code, e.g. +14155550100.");
    const rows = [...unique.values()].map((c) => ({
        phone_number: c.phone_number,
        name: c.name || null,
        company_name: c.company_name || null,
        audience_id: audienceId,
        source: c.source || "import",
    }));
    // unique per audience: a number in another audience is added here too, not moved
    const { data, error } = await db().from("whatsapp_audience_contacts").upsert(rows, { onConflict: "audience_id,phone_number" }).select();
    if (error) return errResult("internal", error.message);
    return okResult({ contacts: (data ?? []) as AudienceContactRow[], duplicates_removed: contacts.length - invalid - rows.length, invalid_removed: invalid });
};

export interface AddContactInput {
    phone_number: string;
    name?: string;
    company_name?: string;
    custom_fields?: Record<string, unknown>;
}

export interface AddContactsResult {
    success: AudienceContactRow[];
    failed: { contact: AddContactInput; error: string; errorCode: string }[];
}

/**
 * Add contacts through the API or MCP. Each row is inserted on its own; a number already in this audience is
 * reported per row and left as it is. Being in another audience is fine.
 */
export const addAudienceContacts = async (
    audienceId: string,
    contacts: AddContactInput[],
    source = "api_upload"
): Promise<ServiceResult<AddContactsResult>> => {
    if (!Array.isArray(contacts) || contacts.length === 0) return errResult("invalid_input", "contacts must be a non-empty array");
    if (contacts.length > 5000) return errResult("invalid_input", "At most 5000 contacts per call");
    const found = await getAudience(audienceId);
    if (found.error !== undefined) return found;
    if (found.data.is_group) return errResult("invalid_input", `Audience ${found.data.name} is a group audience; link groups to it instead`);

    const result: AddContactsResult = { success: [], failed: [] };
    for (const contact of contacts) {
        const phone = String(contact?.phone_number ?? "").trim();
        if (!PHONE_REGEX.test(phone)) {
            result.failed.push({ contact, error: "phone_number must be 8-15 digits, optionally starting with +", errorCode: "invalid_phone_number" });
            continue;
        }
        const { data, error } = await db()
            .from("whatsapp_audience_contacts")
            .insert({
                phone_number: phone,
                name: contact.name || null,
                company_name: contact.company_name || null,
                audience_id: audienceId,
                status: "new",
                subscription_status: "subscribed",
                source,
                custom_fields: contact.custom_fields ?? null,
            })
            .select()
            .single();
        if (!error) {
            result.success.push(data as AudienceContactRow);
            continue;
        }
        if (error.code === "23505") {
            // unique per audience, so the clash is in this audience
            result.failed.push({ contact, error: "Already in this audience", errorCode: "duplicate_contact_found" });
            continue;
        }
        log.error(`[Audience] import ${contact.phone_number}: ${error.message}`);
        result.failed.push({ contact, error: "Could not save this contact", errorCode: "insert_failed" });
    }
    return okResult(result);
};

/** Edit a contact. Only the fields given change. audienceId, when given, must be the contact's audience. */
export const updateAudienceContact = async (
    id: string,
    patch: {
        phone_number?: string;
        name?: string | null;
        company_name?: string | null;
        subscription_status?: "subscribed" | "unsubscribed";
        custom_fields?: Record<string, unknown> | null;
    },
    audienceId?: string
): Promise<ServiceResult<AudienceContactRow>> => {
    if (!id) return errResult("invalid_input", "contact id is required");
    const values = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
    if (Object.keys(values).length === 0) return errResult("invalid_input", "Nothing to change");
    if (values.subscription_status !== undefined && !["subscribed", "unsubscribed"].includes(String(values.subscription_status))) {
        return errResult("invalid_input", "subscription_status must be subscribed or unsubscribed");
    }
    let query = db().from("whatsapp_audience_contacts").update(values).eq("id", id);
    if (audienceId) query = query.eq("audience_id", audienceId);
    const { data, error } = await query.select().maybeSingle();
    if (error?.code === "23505") return errResult("conflict", "Another contact in this audience already has this phone number.");
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No contact with id ${id}${audienceId ? ` in audience ${audienceId}` : ""}`);
    return okResult(data as AudienceContactRow);
};

/** Delete contacts by id. audienceId, when given, limits the delete to that audience. */
export const deleteAudienceContacts = async (ids: string[], audienceId?: string): Promise<ServiceResult<{ deleted: number }>> => {
    if (!Array.isArray(ids) || ids.length === 0) return errResult("invalid_input", "No contacts selected.");
    let found = db().from("whatsapp_audience_contacts").select("id").in("id", ids);
    if (audienceId) found = found.eq("audience_id", audienceId);
    const { data: rows, error: findError } = await found;
    if (findError) return errResult("internal", findError.message);
    const existing = ((rows ?? []) as { id: string }[]).map((r) => r.id);
    if (existing.length === 0) return errResult("not_found", "None of those contacts exist" + (audienceId ? " in this audience" : ""));
    const { error } = await db().from("whatsapp_audience_contacts").delete().in("id", existing);
    if (error) return errResult("internal", error.message);
    return okResult({ deleted: existing.length });
};

/** Mark contacts unsubscribed: campaigns and every one-to-one send then skip their numbers. */
export const unsubscribeAudienceContacts = async (ids: string[], audienceId?: string): Promise<ServiceResult<{ unsubscribed: number }>> => {
    if (!Array.isArray(ids) || ids.length === 0) return errResult("invalid_input", "No contacts selected.");
    let query = db().from("whatsapp_audience_contacts").update({ subscription_status: "unsubscribed" }).in("id", ids);
    if (audienceId) query = query.eq("audience_id", audienceId);
    const { data, error } = await query.select("id");
    if (error) return errResult("internal", error.message);
    const n = (data ?? []).length;
    if (n === 0) return errResult("not_found", "None of those contacts exist" + (audienceId ? " in this audience" : ""));
    return okResult({ unsubscribed: n });
};

export const contactsMessage = {
    deleted: (n: number) => `${plural(n, "contact")} deleted successfully!`,
    unsubscribed: (n: number) => `${plural(n, "contact")} unsubscribed successfully!`,
};

// ── linked WhatsApp groups ───────────────────────────────────────────────────────────────────────────────────────

export const listAudienceGroups = async (audienceId: string): Promise<ServiceResult<AudienceGroupRow[]>> => {
    if (!audienceId) return errResult("invalid_input", "audience id is required");
    const { data, error } = await db().from("whatsapp_groups").select("id, group_id, group_name").eq("audience_id", audienceId);
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as AudienceGroupRow[]);
};

/** Link one group (dashboard). */
export const linkAudienceGroup = async (audienceId: string, groupId: string, groupName: string | null): Promise<ServiceResult<AudienceGroupRow>> => {
    if (!audienceId || !groupId) return errResult("invalid_input", "audience id and group_id are required");
    const { data, error } = await db()
        .from("whatsapp_groups")
        .insert({ audience_id: audienceId, group_id: groupId, group_name: groupName })
        .select()
        .single();
    if (error?.code === "23505") return errResult("conflict", "This group is already linked to the audience.");
    if (error?.code === "23503") return errResult("not_found", `No audience with id ${audienceId}`);
    if (error) return errResult("internal", error.message);
    return okResult(data as AudienceGroupRow);
};

/** Link several groups (API/MCP). Already linked groups are skipped, not errors. */
export const linkAudienceGroups = async (
    audienceId: string,
    groups: { group_id: string; group_name?: string | null }[]
): Promise<ServiceResult<{ linked: AudienceGroupRow[]; already_linked: string[] }>> => {
    if (!Array.isArray(groups) || groups.length === 0) return errResult("invalid_input", "groups must be a non-empty array");
    const found = await getAudience(audienceId);
    if (found.error !== undefined) return found;
    if (!found.data.is_group) return errResult("invalid_input", `Audience ${found.data.name} holds phone contacts; only group audiences take groups`);
    const linked: AudienceGroupRow[] = [];
    const already: string[] = [];
    for (const g of groups) {
        const groupId = String(g?.group_id ?? "").trim();
        if (!groupId.endsWith("@g.us")) return errResult("invalid_input", `group_id must be a WhatsApp group id ending in @g.us (got "${groupId}")`);
        const r = await linkAudienceGroup(audienceId, groupId, g.group_name ?? null);
        if (r.error === "conflict") already.push(groupId);
        else if (r.error !== undefined) return r;
        else linked.push(r.data);
    }
    return okResult({ linked, already_linked: already });
};

export const unlinkAudienceGroup = async (audienceId: string, groupId: string): Promise<ServiceResult<{ audience_id: string; group_id: string; unlinked: true }>> => {
    if (!audienceId || !groupId) return errResult("invalid_input", "audience id and group id are required");
    const { data, error } = await db().from("whatsapp_groups").delete().eq("audience_id", audienceId).eq("group_id", groupId).select("id");
    if (error) return errResult("internal", error.message);
    if ((data ?? []).length === 0) return errResult("not_found", `Group ${groupId} is not linked to audience ${audienceId}`);
    return okResult({ audience_id: audienceId, group_id: groupId, unlinked: true });
};
