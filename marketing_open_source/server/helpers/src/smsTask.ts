import { sendSms, log, perWorkspace } from "../../config";
import { replaceTemplateVariables } from "./templateUtils";
import {
    getOldestActiveSmsCampaignWithContact,
    getSmsStats,
    getSmsSettings,
    updateSmsCampaignToCompleted,
    updateSmsSendingLogStatus,
} from "../../supabase";
import type { SmsContact } from "../../supabase";

/**
 * Replace SMS template variables with contact-specific values.
 * Same placeholders as WhatsApp: {{name}}, {{phone_number}}, {{company_name}}
 */
function personalizeSmsBody(messageBody: string, contact: SmsContact): string {
    return messageBody
        .replace(/\{\{name\}\}/g, contact.name ?? "")
        .replace(/\{\{phone_number\}\}/g, contact.phone_number ?? "")
        .replace(/\{\{company_name\}\}/g, contact.company_name ?? "");
}

// Break delay state — mirrors schedulerState pattern for WhatsApp, one per workspace
const smsBreak = perWorkspace(() => ({ until: null as Date | null }));

/**
 * Main SMS task — sends one SMS for the oldest active SMS campaign.
 * Respects rate limits from sms_stats view and break times from sms_settings.
 */
export const smsTask = async (): Promise<void> => {
    // Honour break period
    const breakUntil = smsBreak().until;
    if (breakUntil && new Date() < breakUntil) {
        log.info(`SMS on break until ${breakUntil.toISOString()}`);
        return;
    }

    // Check rate limit
    const limitExceeded = await getSmsStats();
    if (limitExceeded) {
        log.warning("SMS message limit exceeded. Taking a break.");
        const settings = await getSmsSettings();
        if (settings) {
            const breakMs =
                (settings.break_min_minutes +
                    Math.random() * (settings.break_max_minutes - settings.break_min_minutes)) *
                60 *
                1000;
            const until = new Date(Date.now() + breakMs);
            smsBreak().until = until;
            log.scheduler(
                `SMS break: ${settings.break_min_minutes}–${settings.break_max_minutes} min until ${until.toISOString()}`
            );
        }
        return;
    }

    const { campaign, sendingLog, contact, template } = await getOldestActiveSmsCampaignWithContact();

    if (!campaign) {
        log.debug("No active SMS campaign found");
        return;
    }

    if (!sendingLog) {
        // Campaign has no pending contacts → mark completed
        const result = await updateSmsCampaignToCompleted(campaign.id);
        if (result.success) {
            log.success(`SMS campaign ${campaign.id} marked as completed`);
            await smsTask(); // recurse to pick up next campaign
        } else {
            log.error(`Failed to complete SMS campaign ${campaign.id}: ${result.error}`);
        }
        return;
    }

    if (!contact || !template?.message_body) {
        log.error("SMS contact or template missing — skipping log entry");
        await updateSmsSendingLogStatus(sendingLog.id, "failed", {
            error_message: "Missing contact or template",
        });
        return;
    }

    const personalizedBody = personalizeSmsBody(template.message_body, contact);

    log.message(`Sending SMS to ${contact.phone_number}`);
    const result = await sendSms(contact.phone_number, personalizedBody);

    if (result.success) {
        await updateSmsSendingLogStatus(sendingLog.id, "sent", { message_sid: result.sid });
        log.success(`SMS sent to ${contact.phone_number} — SID: ${result.sid}`);
    } else {
        log.error(`Failed to send SMS to ${contact.phone_number}: ${result.error}`);
        await updateSmsSendingLogStatus(sendingLog.id, "failed", { error_message: result.error ?? "Unknown error" });
    }
};
