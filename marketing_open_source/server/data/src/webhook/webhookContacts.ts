// Webhook contacts: numbers whose incoming WhatsApp messages are forwarded to the external webhook.
// Shared by the dashboard (lib/webhook/webhook-contact.action.ts), /v1/webhook-contacts and the crm MCP server.

import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

export interface WebhookContact {
    id: number;
    username: string;
    contact_number: string;
    is_active: boolean;
    created_at: string;
}

const DUPLICATE = "A contact with this number already exists.";

const parseId = (id: number | string): number | null => {
    const n = Number(id);
    return Number.isInteger(n) && n > 0 ? n : null;
};

const checkFields = (p: { username?: unknown; contact_number?: unknown }, required: boolean): { username?: string; contact_number?: string } | string => {
    const out: { username?: string; contact_number?: string } = {};
    if (p.username !== undefined || required) {
        if (typeof p.username !== "string" || !p.username.trim()) return "username is required";
        if (p.username.trim().length > 200) return "username is longer than 200 characters";
        out.username = p.username.trim();
    }
    if (p.contact_number !== undefined || required) {
        if (typeof p.contact_number !== "string" || !p.contact_number.trim()) return "contact_number is required";
        if (p.contact_number.trim().length > 40) return "contact_number is too long";
        out.contact_number = p.contact_number.trim();
    }
    return out;
};

export const listWebhookContacts = async (): Promise<ServiceResult<WebhookContact[]>> => {
    const { data, error } = await getDb().from("webhook_contact").select("*").order("created_at", { ascending: false });
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as WebhookContact[]);
};

export const addWebhookContact = async (payload: { username: string; contact_number: string }): Promise<ServiceResult<WebhookContact>> => {
    const fields = checkFields(payload, true);
    if (typeof fields === "string") return errResult("invalid_input", fields);
    const db = getDb();
    const { data: existing } = await db.from("webhook_contact").select("id").eq("contact_number", fields.contact_number!).maybeSingle();
    if (existing) return errResult("conflict", DUPLICATE);
    const { data, error } = await db.from("webhook_contact").insert({ username: fields.username, contact_number: fields.contact_number }).select("*").single();
    if (error) return error.code === "23505" ? errResult("conflict", DUPLICATE) : errResult("internal", error.message);
    return okResult(data as WebhookContact);
};

/** Change the name, number and/or on/off state. Only the fields given change. */
export const updateWebhookContact = async (
    id: number | string,
    payload: { username?: string; contact_number?: string; is_active?: boolean }
): Promise<ServiceResult<WebhookContact>> => {
    const n = parseId(id);
    if (n === null) return errResult("invalid_input", "id must be a positive whole number");
    const fields = checkFields(payload, false);
    if (typeof fields === "string") return errResult("invalid_input", fields);
    const values: Record<string, unknown> = { ...fields };
    if (payload.is_active !== undefined) {
        if (typeof payload.is_active !== "boolean") return errResult("invalid_input", "is_active must be true or false");
        values.is_active = payload.is_active;
    }
    if (!Object.keys(values).length) return errResult("invalid_input", "Nothing to change: give username, contact_number or is_active");
    const db = getDb();
    if (fields.contact_number) {
        const { data: existing } = await db.from("webhook_contact").select("id").eq("contact_number", fields.contact_number).neq("id", n).maybeSingle();
        if (existing) return errResult("conflict", DUPLICATE);
    }
    const { data, error } = await db.from("webhook_contact").update(values).eq("id", n).select("*");
    if (error) return error.code === "23505" ? errResult("conflict", DUPLICATE) : errResult("internal", error.message);
    const row = (data ?? [])[0];
    if (!row) return errResult("not_found", `No webhook contact with id ${n}`);
    return okResult(row as WebhookContact);
};

export const deleteWebhookContact = async (id: number | string): Promise<ServiceResult<{ id: number; deleted: true }>> => {
    const n = parseId(id);
    if (n === null) return errResult("invalid_input", "id must be a positive whole number");
    const { data, error } = await getDb().from("webhook_contact").delete().eq("id", n).select("id");
    if (error) return errResult("internal", error.message);
    if (!(data ?? []).length) return errResult("not_found", `No webhook contact with id ${n}`);
    return okResult({ id: n, deleted: true });
};
