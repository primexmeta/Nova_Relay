import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

// Campaign templates (whatsapp_templates): body text with {{placeholders}} and an optional media URL.

export interface TemplateRow {
    id: string;
    name: string;
    description: string | null;
    message_body: string | null;
    status: string | null;
    media_url: string | null;
    created_at: string;
    updated_at: string;
}

export interface TemplateInput {
    name?: string;
    description?: string | null;
    message_body?: string | null;
    media_url?: string | null;
}

const MAX_BODY = 65536;

const checkInput = (input: TemplateInput, creating: boolean): string | null => {
    if (creating && !String(input.name ?? "").trim()) return "name is required";
    if (input.name !== undefined && !String(input.name).trim()) return "name cannot be empty";
    if (input.message_body && input.message_body.length > MAX_BODY) return `message_body is longer than ${MAX_BODY} characters`;
    if (input.media_url && !/^(https?:\/\/|\/files\/)/.test(input.media_url)) return "media_url must be an http(s) URL or a /files/... URL from POST /v1/media";
    return null;
};

export const listTemplates = async (): Promise<ServiceResult<TemplateRow[]>> => {
    const { data, error } = await getDb().from("whatsapp_templates").select("*").order("created_at", { ascending: false });
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as TemplateRow[]);
};

export const getTemplate = async (id: string): Promise<ServiceResult<TemplateRow>> => {
    if (!id) return errResult("invalid_input", "template id is required");
    const { data, error } = await getDb().from("whatsapp_templates").select("*").eq("id", id).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No template with id ${id}`);
    return okResult(data as TemplateRow);
};

/** New templates start as draft. Empty strings are stored as null, as the dashboard form always did. */
export const createTemplate = async (input: TemplateInput): Promise<ServiceResult<TemplateRow>> => {
    const problem = checkInput(input, true);
    if (problem) return errResult("invalid_input", problem);
    const { data, error } = await getDb()
        .from("whatsapp_templates")
        .insert({
            name: String(input.name).trim(),
            description: input.description || null,
            message_body: input.message_body || null,
            media_url: input.media_url || null,
            status: "draft",
        })
        .select()
        .single();
    if (error) return errResult("internal", error.message);
    return okResult(data as TemplateRow);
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
    if (Object.keys(values).length === 0) return errResult("invalid_input", "Nothing to change");
    const { data, error } = await getDb().from("whatsapp_templates").update(values).eq("id", id).select().maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No template with id ${id}`);
    return okResult(data as TemplateRow);
};

/** Campaigns that used it are left without a template (template_id becomes null). */
export const deleteTemplate = async (id: string): Promise<ServiceResult<{ id: string; deleted: true }>> => {
    const found = await getTemplate(id);
    if (found.error !== undefined) return found;
    const { error } = await getDb().from("whatsapp_templates").delete().eq("id", id);
    if (error) return errResult("internal", error.message);
    return okResult({ id, deleted: true });
};
