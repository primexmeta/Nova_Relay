import { getDb } from "../../../../lib/db";
import { errResult, okResult, type ServiceResult } from "../../../config/src/apiResult";

export interface ListOutboxOptions {
    status?: string;
    toNumber?: string;
    limit?: number;
}

/**
 * Queue (outbox) rows: what wa_send_text, wa_send_media and POST /v1/message queued, newest first, with their status.
 * The table also keeps received messages ("received") and chat history synced for the AI (it carries WhatsApp's id);
 * both are left out. Queued rows have no wa_message_id.
 */
export const listOutbox = async (opts: ListOutboxOptions = {}): Promise<ServiceResult<Record<string, unknown>[]>> => {
    const limit = Math.min(Math.max(Math.trunc(opts.limit ?? 50), 1), 200);
    let query = getDb()
        .from("whatsapp_inbox_messages")
        .select("*")
        .neq("status", "received")
        .is("wa_message_id", null)
        .order("created_at", { ascending: false })
        .limit(limit);
    if (opts.status) query = query.eq("status", opts.status);
    if (opts.toNumber) query = query.eq("to_number", opts.toNumber);
    const { data, error } = await query;
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as Record<string, unknown>[]);
};
