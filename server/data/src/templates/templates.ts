import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { isTemplateType, normalizeTemplatePayload, TEMPLATE_TYPES, type TemplatePayload, type TemplateType } from "../../../../lib/templates/message-types";

// Campaign templates (whatsapp_templates): body text with {{placeholders}} and an optional media URL, or a poll,
// event, location or contact card (message_type + payload). For those the body, if any, is sent first on its own.

export interface TemplateRow {
    id: string;
    name: string;
    description: string | null;
    message_body: string | null;
    status: string | null;
    media_url: string | null;
    message_type: TemplateType;
    payload: TemplatePayload | null;
    created_at: string;
    updated_at: string;
}

export interface TemplateInput {
    name?: string;
    description?: string | null;
    message_body?: string | null;
    media_url?: string | null;
    message_type?: string;
    payload?: unknown;
}

const MAX_BODY = 65536;

const checkInput = (input: TemplateInput, creating: boolean): string | null => {
    if (creating && !String(input.name ?? "").trim()) return "name is required";
    if (input.name !== undefined && !String(input.name).trim()) return "name cannot be empty";
    if (input.message_body && input.message_body.length > MAX_BODY) return `message_body is longer than ${MAX_BODY} characters`;
    if (input.media_url && !/^(https?:\/\/|\/files\/)/.test(input.media_url)) return "media_url must be an http(s) URL or a /files/... URL from POST /v1/media";
    if (input.message_type !== undefined && !isTemplateType(input.message_type)) return `message_type must be one of ${TEMPLATE_TYPES.join(", ")}`;
    return null;
};

/** Type and payload to store, from the input and (on update) the template as it is. */
const typeAndPayload = (input: TemplateInput, current: TemplateRow | null): { message_type: TemplateType; payload: TemplatePayload | null } | string => {
    const type = (input.message_type ?? current?.message_type ?? "text") as TemplateType;
    const raw = input.payload !== undefined ? input.payload : type === current?.message_type ? current?.payload : undefined;
    const r = normalizeTemplatePayload(type, raw);
    return "error" in r ? r.error : { message_type: type, payload: r.payload };
};

/** Rows written before message types existed, or by hand, read as plain text. */
const withType = (row: Record<string, unknown>): TemplateRow => {
    let payload = row.payload ?? null;
    if (typeof payload === "string") {
        try {
            payload = JSON.parse(payload);
        } catch {
            payload = null;
        }
    }
    return { ...(row as unknown as TemplateRow), message_type: isTemplateType(row.message_type) ? row.message_type : "text", payload: payload as TemplatePayload | null };
};

export const listTemplates = async (): Promise<ServiceResult<TemplateRow[]>> => {
    const { data, error } = await getDb().from("whatsapp_templates").select("*").order("created_at", { ascending: false });
    if (error) return errResult("internal", error.message);
    return okResult(((data ?? []) as Record<string, unknown>[]).map(withType));
};

export const getTemplate = async (id: string): Promise<ServiceResult<TemplateRow>> => {
    if (!id) return errResult("invalid_input", "template id is required");
    const { data, error } = await getDb().from("whatsapp_templates").select("*").eq("id", id).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No template with id ${id}`);
    return okResult(withType(data as Record<string, unknown>));
};

/** New templates start as draft. Empty strings are stored as null, as the dashboard form always did. */
export const createTemplate = async (input: TemplateInput): Promise<ServiceResult<TemplateRow>> => {
    const problem = checkInput(input, true);
    if (problem) return errResult("invalid_input", problem);
    const typed = typeAndPayload(input, null);
    if (typeof typed === "string") return errResult("invalid_input", typed);
    const { data, error } = await getDb()
        .from("whatsapp_templates")
        .insert({
            name: String(input.name).trim(),
            description: input.description || null,
            message_body: input.message_body || null,
            // an attachment goes with plain messages only
            media_url: typed.message_type === "text" ? input.media_url || null : null,
            message_type: typed.message_type,
            payload: typed.payload,
            status: "draft",
        })
        .select()
        .single();
    if (error) return errResult("internal", error.message);
    return okResult(withType(data as Record<string, unknown>));
};

/** Only the fields given change ("" clears description, body or media). */
export const updateTemplate = async (id: string, input: TemplateInput): Promise<ServiceResult<TemplateRow>> => {
    if (!id) return errResult("invalid_input", "template id is required");
    const problem = checkInput(input, false);
    if (problem) return errResult("invalid_input", problem);
    const values: Record<string, unknown> = {};
    if (input.name !== undefined) values.name = String(input.name).trim();
    if (input.description !== undefined) values.description = input.description || null;
    if (input.message_body !== undefined) values.message_body = input.message_body || null;
    if (input.media_url !== undefined) values.media_url = input.media_url || null;
    if (input.message_type !== undefined || input.payload !== undefined || input.media_url) {
        const current = await getTemplate(id);
        if (current.error !== undefined) return current;
        let type = current.data.message_type;
        if (input.message_type !== undefined || input.payload !== undefined) {
            const typed = typeAndPayload(input, current.data);
            if (typeof typed === "string") return errResult("invalid_input", typed);
            values.message_type = type = typed.message_type;
            values.payload = typed.payload;
        }
        // an attachment goes with plain messages only
        if (type !== "text") values.media_url = null;
    }
    if (Object.keys(values).length === 0) return errResult("invalid_input", "Nothing to change");
    const { data, error } = await getDb().from("whatsapp_templates").update(values).eq("id", id).select().maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No template with id ${id}`);
    return okResult(withType(data as Record<string, unknown>));
};

/** Campaigns that used it are left without a template (template_id becomes null). */
export const deleteTemplate = async (id: string): Promise<ServiceResult<{ id: string; deleted: true }>> => {
    const found = await getTemplate(id);
    if (found.error !== undefined) return found;
    const { error } = await getDb().from("whatsapp_templates").delete().eq("id", id);
    if (error) return errResult("internal", error.message);
    return okResult({ id, deleted: true });
};
