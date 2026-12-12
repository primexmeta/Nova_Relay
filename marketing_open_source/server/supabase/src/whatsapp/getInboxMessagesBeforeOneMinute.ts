import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";
import type { InboxMessage } from "./insertInboxMessage";

/**
 * Get all inbox messages where execution_time is less than current time + 55 seconds
 * and status is pending
 * @returns Array of inbox messages or empty array
 */
export const getInboxMessagesBeforeOneMinute = async (): Promise<InboxMessage[]> => {
    try {
        // Calculate current time + 55 seconds
        const oneMinuteFromNow = new Date();
        oneMinuteFromNow.setSeconds(oneMinuteFromNow.getSeconds() + 55);
        
        const { data, error } = await supabase
            .from("whatsapp_inbox_messages")
            .select("*")
            .eq("status", "pending")
            .lt("execution_time", oneMinuteFromNow.toISOString())
            .order("execution_time", { ascending: true });

        if (error) {
            log.error(`Error fetching inbox messages: ${error.message}`);
            return [];
        }

        return data || [];
    } catch (error) {
        log.error("Unexpected error in getInboxMessagesBeforeOneMinute");
        return [];
    }
};
