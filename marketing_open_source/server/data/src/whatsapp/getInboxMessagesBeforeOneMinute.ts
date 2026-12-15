import { db } from "../../../config";
import { log } from "../../../config";
import type { InboxMessage } from "./insertInboxMessage";
import { isOptedOut } from "../optOuts/optOuts";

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
        
        const { data, error } = await db
            .from("whatsapp_inbox_messages")
            .select("*")
            .eq("status", "pending")
            .lt("execution_time", oneMinuteFromNow.toISOString())
            .order("execution_time", { ascending: true });

        if (error) {
            log.error(`Error fetching inbox messages: ${error.message}`);
            return [];
        }

        // Queued API sends to someone who opted out are never sent: mark them failed and drop them (F25).
        const ready: InboxMessage[] = [];
        for (const m of (data || []) as InboxMessage[]) {
            if (await isOptedOut(m.to_number)) {
                await db.from("whatsapp_inbox_messages").update({ status: "failed", is_opted_out: true }).eq("id", m.id);
                log.info(`Not sending queued message ${m.id}: ${m.to_number} opted out`);
                continue;
            }
            ready.push(m);
        }
        return ready;
    } catch (error) {
        log.error("Unexpected error in getInboxMessagesBeforeOneMinute");
        return [];
    }
};
