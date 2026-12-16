import { db, log } from "../../config";
import { insertAutoReplyLog, markLeadFollowupSent, upsertLeadFields, getLeadsDueForFollowup } from "../../data";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { senderForChannel } from "../../channels";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { extractLeadFields } from "./extractor";
import { normalizeLeadCaptureConfig, type LeadCaptureConfig } from "./config";

export * from "./config";

export const LEAD_CAPTURE_KEY = "lead_capture";

export interface LeadCaptureAutomation { enabled: boolean; channel: Channel; config: LeadCaptureConfig }

export const loadLeadCaptureAutomation = async (): Promise<LeadCaptureAutomation> => {
    const row = await getAutomation(LEAD_CAPTURE_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeLeadCaptureConfig(row?.config) };
};

const activeOn = (a: LeadCaptureAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;

const matchesTrigger = (config: LeadCaptureConfig, body: string): boolean => {
    if (config.trigger === "always") return true;
    const lower = body.toLowerCase();
    return config.trigger_keywords.some((k) => k.trim() && lower.includes(k.trim().toLowerCase()));
};

/**
 * Passive side effect: never sends anything and never reports "handled", so it runs
 * alongside whichever automation (if any) actually replies. Call on every inbound DM.
 */
export const captureLead = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    name?: string,
    preloaded?: LeadCaptureAutomation
): Promise<void> => {
    const automation = preloaded ?? (await loadLeadCaptureAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return;
    if (!matchesTrigger(config, body)) return;

    const fields = await extractLeadFields(config, body, chatId);
    if (!fields) return;
    await upsertLeadFields(chatId, name ?? null, fields, body);
    log.info(`[LeadCapture] ${chatId}: captured ${Object.keys(fields).join(", ")}`);
};

const fillTemplate = (template: string, lead: { contact_name: string | null; name: string | null; need: string | null }) =>
    template
        .replace(/\{\{name\}\}/g, lead.name || lead.contact_name || "there")
        .replace(/\{\{need\}\}/g, lead.need || "that");

/** Did this chat write to us after `iso`? (wa_contact_last_inbound: one row per contact.) */
const wroteSince = async (chatId: string, iso: string): Promise<boolean> => {
    const { data } = await db.from("wa_contact_last_inbound").select("last_inbound_at").eq("chat_id", chatId).maybeSingle();
    const last = (data as { last_inbound_at?: string | null } | null)?.last_inbound_at;
    return !!last && Date.parse(last) > Date.parse(iso);
};

/** Runs once a minute from the ticker: nudges leads that have sat untouched past the cutoff. */
export const tickLeadFollowUp = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadLeadCaptureAutomation();
    if (!enabled || !config.followup.enabled) return;
    const sender = await senderForChannel(channel);
    if (!sender) return;

    const cutoff = new Date(now.getTime() - config.followup.after_hours * 3_600_000).toISOString();
    const due = await getLeadsDueForFollowup(cutoff);
    for (const lead of due) {
        // Opted out (STOP / unsubscribed) or excluded: never nudge. Close the lead's one-shot slot so it
        // neither fires later nor keeps a place in the 50-row due window ahead of other leads.
        if (isExcludedNumber(lead.chat_id, config.excluded_numbers) || (await isOptedOut(lead.chat_id))) {
            await markLeadFollowupSent(lead.id);
            continue;
        }
        // Still talking (just not about new lead details): not quiet yet, nudge once they go quiet.
        if (await wroteSince(lead.chat_id, cutoff)) continue;
        try {
            const message = fillTemplate(config.followup.message, lead);
            await sender.sendText(lead.chat_id, message);
            await markLeadFollowupSent(lead.id);
            await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: lead.chat_id, reply_type: "lead_followup", trigger_text: null, reply_text: message });
            log.info(`[LeadCapture] follow-up sent to ${lead.chat_id}`);
        } catch (e) {
            log.error(`[LeadCapture] follow-up to ${lead.chat_id} failed: ${e instanceof Error ? e.message : e}`);
        }
    }
};
