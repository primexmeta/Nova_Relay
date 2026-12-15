import { db } from "../../../config";
import { log } from "../../../config";

export interface WaBookingRequest {
    id: string;
    chat_id: string;
    contact_name: string | null;
    name: string | null;
    preferred_date: string | null;
    preferred_time: string | null;
    reason: string | null;
    status: "pending" | "confirmed" | "cancelled";
    created_at: string;
    updated_at: string;
}

export const insertBookingRequest = async (row: {
    chatId: string;
    contactName: string | null;
    name: string | null;
    preferredDate: string | null;
    preferredTime: string | null;
    reason: string | null;
}): Promise<void> => {
    const { error } = await db.from("wa_booking_requests").insert({
        chat_id: row.chatId,
        contact_name: row.contactName,
        name: row.name,
        preferred_date: row.preferredDate,
        preferred_time: row.preferredTime,
        reason: row.reason,
    });
    if (error) log.error(`Failed to insert wa_booking_requests for ${row.chatId}: ${error.message}`);
};

export const getBookingRequests = async (limit = 50): Promise<WaBookingRequest[]> => {
    const { data, error } = await db.from("wa_booking_requests").select("*").order("created_at", { ascending: false }).limit(limit);
    if (error) {
        log.error(`Failed to fetch wa_booking_requests: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaBookingRequest[];
};
