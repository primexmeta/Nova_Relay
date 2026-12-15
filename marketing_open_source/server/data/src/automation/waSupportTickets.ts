import { db } from "../../../config";
import { log } from "../../../config";

export interface WaSupportTicket {
    id: string;
    ref: string;
    chat_id: string;
    contact_name: string | null;
    issue_summary: string | null;
    order_reference: string | null;
    status: "open" | "in_progress" | "resolved" | "closed";
    created_at: string;
    updated_at: string;
}

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I — easier to read back over chat
const randomRef = () => "T-" + Array.from({ length: 5 }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

/** Inserts a new ticket with a short human-readable ref, retrying on the rare collision. */
export const insertSupportTicket = async (row: {
    chatId: string;
    contactName: string | null;
    issueSummary: string | null;
    orderReference: string | null;
}): Promise<string | null> => {
    for (let attempt = 0; attempt < 3; attempt++) {
        const ref = randomRef();
        const { error } = await db.from("wa_support_tickets").insert({
            ref,
            chat_id: row.chatId,
            contact_name: row.contactName,
            issue_summary: row.issueSummary,
            order_reference: row.orderReference,
        });
        if (!error) return ref;
        if (error.code !== "23505") {
            log.error(`Failed to insert wa_support_tickets for ${row.chatId}: ${error.message}`);
            return null;
        }
        // 23505 = unique_violation on ref — collision, try again with a new one
    }
    log.error(`Failed to insert wa_support_tickets for ${row.chatId}: could not generate a unique ref`);
    return null;
};

export const getSupportTickets = async (limit = 50): Promise<WaSupportTicket[]> => {
    const { data, error } = await db.from("wa_support_tickets").select("*").order("created_at", { ascending: false }).limit(limit);
    if (error) {
        log.error(`Failed to fetch wa_support_tickets: ${error.message}`);
        return [];
    }
    return (data ?? []) as WaSupportTicket[];
};
