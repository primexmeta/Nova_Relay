import { db } from "../../../config";
import { log } from "../../../config";

export interface WaFeedbackRequest {
    id: string;
    chat_id: string;
    contact_name: string | null;
    source_type: "ticket";
    source_id: string;
    rating: number | null;
    comment: string | null;
    status: "pending" | "responded" | "skipped";
    created_at: string;
    responded_at: string | null;
}

/** Resolved/closed tickets, past the delay, that don't have a feedback row yet. */
export const getTicketsDueForFeedback = async (updatedBeforeIso: string): Promise<{ id: string; ref: string; chat_id: string; contact_name: string | null }[]> => {
    const { data: asked, error: askedError } = await db.from("wa_feedback_requests").select("source_id").eq("source_type", "ticket");
    if (askedError) {
        log.error(`Failed to check existing feedback requests: ${askedError.message}`);
        return [];
    }
    const askedIds = (asked ?? []).map((r) => r.source_id);

    let query = db
        .from("wa_support_tickets")
        .select("id, ref, chat_id, contact_name")
        .in("status", ["resolved", "closed"])
        .lt("updated_at", updatedBeforeIso)
        .order("updated_at", { ascending: true })
        .limit(50);
    if (askedIds.length) query = query.not("id", "in", `(${askedIds.join(",")})`);

    const { data, error } = await query;
    if (error) {
        log.error(`Failed to fetch tickets due for feedback: ${error.message}`);
        return [];
    }
    return data ?? [];
};

export const createFeedbackRequest = async (chatId: string, contactName: string | null, ticketId: string): Promise<void> => {
    const { error } = await db.from("wa_feedback_requests").insert({ chat_id: chatId, contact_name: contactName, source_type: "ticket", source_id: ticketId });
    if (error) log.error(`Failed to create feedback request for ticket ${ticketId}: ${error.message}`);
};

export const getPendingFeedbackRequest = async (chatId: string): Promise<WaFeedbackRequest | null> => {
    const { data, error } = await db
        .from("wa_feedback_requests")
        .select("*")
        .eq("chat_id", chatId)
        .eq("status", "pending")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
    if (error) {
        log.error(`Failed to fetch pending feedback request for ${chatId}: ${error.message}`);
        return null;
    }
    return data as WaFeedbackRequest | null;
};

export const recordFeedbackResponse = async (id: string, rating: number | null, comment: string | null): Promise<void> => {
    const { error } = await db.from("wa_feedback_requests").update({ rating, comment, status: "responded", responded_at: new Date().toISOString() }).eq("id", id);
    if (error) log.error(`Failed to record feedback response ${id}: ${error.message}`);
};

export const getFeedbackRequests = async (limit = 50): Promise<WaFeedbackRequest[]> => {
    const { data, error } = await db.from("wa_feedback_requests").select("*").order("created_at", { ascending: false }).limit(limit);
    if (error) {
        log.error(`Failed to fetch wa_feedback_requests: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaFeedbackRequest[];
};
