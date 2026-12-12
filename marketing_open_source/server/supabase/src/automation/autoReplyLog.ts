import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface AutoReplyLog {
    id: string;
    platform: "whatsapp" | "email";
    contact_identifier: string;
    reply_type: "ai" | "conditional_flow" | "fallback" | "opt_out_ack" | "handover" | "faq" | "scheduled" | "moderation" | "automod" | "command" | "translation" | "re_engagement" | "digest";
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
        const { error } = await supabase.from("auto_reply_log").insert({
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
    platform: "whatsapp" | "email",
    contactIdentifier?: string,
    limit: number = 50
): Promise<AutoReplyLog[]> => {
    try {
        let query = supabase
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

export const isContactOptedOut = async (
    platform: "whatsapp" | "email",
    contactIdentifier: string
): Promise<boolean> => {
    try {
        const { data, error } = await supabase
            .from("opted_out_contacts")
            .select("id")
            .eq("platform", platform)
            .eq("contact_identifier", contactIdentifier)
            .maybeSingle();
        if (error) {
            log.error(`Failed to check opt-out: ${error.message}`);
            return false;
        }
        return !!data;
    } catch {
        return false;
    }
};

export const markContactOptedOut = async (
    platform: "whatsapp" | "email",
    contactIdentifier: string
): Promise<void> => {
    try {
        const { error } = await supabase
            .from("opted_out_contacts")
            .upsert({ platform, contact_identifier: contactIdentifier }, { onConflict: "platform,contact_identifier" });
        if (error) log.error(`Failed to mark opt-out: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in markContactOptedOut: ${err instanceof Error ? err.message : String(err)}`);
    }
};

// -----------------------------------------------------------------------
// Dedup helpers — set auto_replied_at on inbox rows
// -----------------------------------------------------------------------

export const markInboxEmailAutoReplied = async (inboxEmailId: string): Promise<void> => {
    try {
        const { error } = await supabase
            .from("inbox_emails")
            .update({ auto_replied_at: new Date().toISOString() })
            .eq("id", inboxEmailId)
            .is("auto_replied_at", null); // only update if not already set
        if (error) log.error(`Failed to mark inbox_email auto_replied: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in markInboxEmailAutoReplied: ${err instanceof Error ? err.message : String(err)}`);
    }
};

export const markWAMessageAutoReplied = async (waInboxMessageId: string): Promise<void> => {
    try {
        const { error } = await supabase
            .from("whatsapp_inbox_messages")
            .update({ auto_replied_at: new Date().toISOString() })
            .eq("id", waInboxMessageId)
            .is("auto_replied_at", null);
        if (error) log.error(`Failed to mark wa_inbox_message auto_replied: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in markWAMessageAutoReplied: ${err instanceof Error ? err.message : String(err)}`);
    }
};
