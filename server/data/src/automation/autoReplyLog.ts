import { db } from "../../../config";
import { log } from "../../../config";
import { isOptedOut, markOptedOut } from "../optOuts/optOuts";

export interface AutoReplyLog {
    id: string;
    platform: "whatsapp";
    contact_identifier: string;
    reply_type: "ai" | "conditional_flow" | "fallback" | "opt_out_ack" | "handover" | "faq" | "scheduled" | "moderation" | "automod" | "command" | "translation" | "re_engagement" | "digest" | "group_welcome" | "giveaway" | "engagement" | "invite_tracker" | "business_hours" | "drip" | "feedback" | "lead_followup";
    trigger_text: string | null;
    reply_text: string | null;
    flow_id: string | null;
    flow_step_id: string | null;
    sent_at: string;
    created_at: string;
}

export type InsertAutoReplyLog = Pick<
    AutoReplyLog,
    "platform" | "contact_identifier" | "reply_type"
> & Partial<Pick<AutoReplyLog, "trigger_text" | "reply_text" | "flow_id" | "flow_step_id">>;

export const insertAutoReplyLog = async (payload: InsertAutoReplyLog): Promise<void> => {
    try {
        const { error } = await db.from("auto_reply_log").insert({
            platform: payload.platform,
            contact_identifier: payload.contact_identifier,
            reply_type: payload.reply_type,
            trigger_text: payload.trigger_text ?? null,
            reply_text: payload.reply_text ?? null,
            flow_id: payload.flow_id ?? null,
            flow_step_id: payload.flow_step_id ?? null,
        });
        if (error) log.error(`Failed to insert auto_reply_log: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in insertAutoReplyLog: ${err instanceof Error ? err.message : String(err)}`);
    }
};

export const getAutoReplyLogs = async (
    platform: "whatsapp",
    contactIdentifier?: string,
    limit: number = 50
): Promise<AutoReplyLog[]> => {
    try {
        let query = db
            .from("auto_reply_log")
            .select("*")
            .eq("platform", platform)
            .order("sent_at", { ascending: false })
            .limit(limit);

        if (contactIdentifier) {
            query = query.eq("contact_identifier", contactIdentifier);
        }

        const { data, error } = await query;
        if (error) {
            log.error(`Failed to fetch auto_reply_logs: ${error.message}`);
            return [];
        }
        return data ?? [];
    } catch (err) {
        log.error(`Unexpected error in getAutoReplyLogs: ${err instanceof Error ? err.message : String(err)}`);
        return [];
    }
};

// -----------------------------------------------------------------------
// Opt-out helpers
// -----------------------------------------------------------------------

// Both go through the one opt-out rule (server/data/src/optOut/optOut.ts): numbers are normalised to <digits>@c.us
// and the dashboard unsubscribe list counts too. Groups are never opted out.
export const isContactOptedOut = async (
    _platform: "whatsapp",
    contactIdentifier: string
): Promise<boolean> => isOptedOut(contactIdentifier);

export const markContactOptedOut = async (
    _platform: "whatsapp",
    contactIdentifier: string
): Promise<void> => {
    const r = await markOptedOut(contactIdentifier);
    if (r.error !== undefined) log.error(`Failed to mark opt-out: ${r.message}`);
};

// -----------------------------------------------------------------------
// Dedup helpers — set auto_replied_at on inbox rows
// -----------------------------------------------------------------------

export const markWAMessageAutoReplied = async (waInboxMessageId: string): Promise<void> => {
    try {
        const { error } = await db
            .from("whatsapp_inbox_messages")
            .update({ auto_replied_at: new Date().toISOString() })
            .eq("id", waInboxMessageId)
            .is("auto_replied_at", null);
        if (error) log.error(`Failed to mark wa_inbox_message auto_replied: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in markWAMessageAutoReplied: ${err instanceof Error ? err.message : String(err)}`);
    }
};
