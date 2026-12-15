import { db } from "../../../config";
import { log } from "../../../config";
import { isOptedOut } from "../optOuts/optOuts";

// Types
export type CampaignStatus = "active" | "inactive" | "completed" | "paused";
export type ContactStatus = "pending" | "sent" | "failed" | "delivered";

export interface WhatsappCampaign {
    id: string;
    name: string;
    sent_at: string | null;
    created_at: string;
    delay_min_minutes: number;
    delay_max_minutes: number;
    audience_id: string | null;
    template_id: string | null;
    status: CampaignStatus;
}

export interface WhatsappContact {
    id: string;
    phone_number: string;
    name: string | null;
    company_name: string | null;
    status: string | null;
    custom_fields: Record<string, any> | null;
    created_at: string;
    audience_id: string | null;
    subscription_status: string;
    source: string | null;
}

export interface WhatsappAudience {
    id: string;
    name: string;
    description: string | null;
    created_at: string;
    is_group: boolean | null;
}

export interface WhatsappGroup {
    id: number;
    created_at: string;
    audience_id: string;
    group_id: string;
    group_name: string | null;
}

export interface GroupSendingLog {
    id: number;
    created_at: string;
    campaign_id: string;
    group_id: number;
    status: ContactStatus;
}

export interface SendingLog {
    id: string;
    campaign_id: string;
    contact_id: string;
    status: ContactStatus;
    sent_at: string | null;
    delivered_at: string | null;
    read_at: string | null;
    error_message: string | null;
    message_id: string | null;
    created_at: string;
}

export interface WhatsappTemplate {
    id: string;
    name: string;
    message_body: string | null;
    status: string | null;
    media_url: string | null;
    created_at: string;
    updated_at: string;
    description: string | null;
}

export interface OldestActiveCampaignResponse {
    campaign: WhatsappCampaign | null;
    sendingLog: SendingLog | null;
    contact: WhatsappContact | null;
    template: WhatsappTemplate | null;
    audience: WhatsappAudience | null;
    groupSendingLog: GroupSendingLog | null;
    group: WhatsappGroup | null;
}

/**
 * Gets the oldest active campaign along with its first pending contact or group
 * @returns Campaign, sending log, contact/group, template, and audience details
 */
export const getOldestActiveCampaignWithContact = async (): Promise<OldestActiveCampaignResponse> => {
    try {
        // 1. Get oldest active campaign with template and audience
        const { data: campaignData, error: campaignError } = await db
            .from("whatsapp_campaigns")
            .select("*")
            .eq("status", "active")
            .order("created_at", { ascending: true })
            .limit(1)
            .single();

        if (campaignError || !campaignData) {
            // Only log if it's not a "no rows found" error
            if (campaignError && campaignError.code !== "PGRST116") {
                log.error("Error fetching campaign");
            }
            return { campaign: null, sendingLog: null, contact: null, template: null, audience: null, groupSendingLog: null, group: null };
        }

        // Its template and audience
        const campaign = campaignData;
        const [{ data: template }, { data: audience }] = await Promise.all([
            campaign.template_id ? db.from("whatsapp_templates").select("*").eq("id", campaign.template_id).maybeSingle() : Promise.resolve({ data: null }),
            campaign.audience_id ? db.from("whatsapp_audiences").select("*").eq("id", campaign.audience_id).maybeSingle() : Promise.resolve({ data: null }),
        ]);

        // Check if this is a group campaign or contact campaign
        const isGroupCampaign = audience?.is_group === true;

        if (isGroupCampaign) {
            // 2a. Get first pending group sending log for this campaign
            const { data: groupSendingLog, error: groupLogError } = await db
                .from("whatsapp_group_sending_log")
                .select("*")
                .eq("campaign_id", campaign.id)
                .eq("status", "pending")
                .order("created_at", { ascending: true })
                .limit(1)
                .single();

            if (groupLogError || !groupSendingLog) {
                // Only log if it's not a "no rows found" error
                if (groupLogError && groupLogError.code !== "PGRST116") {
                    log.error("Error fetching group sending log");
                }
                return { campaign, sendingLog: null, contact: null, template, audience, groupSendingLog: null, group: null };
            }

            // 3a. Get group details
            const { data: group, error: groupError } = await db
                .from("whatsapp_groups")
                .select("*")
                .eq("id", groupSendingLog.group_id)
                .single();

            if (groupError || !group) {
                // Only log if it's not a "no rows found" error
                if (groupError && groupError.code !== "PGRST116") {
                    log.error("Error fetching group details");
                }
                return { campaign, sendingLog: null, contact: null, template, audience, groupSendingLog, group: null };
            }

            return {
                campaign,
                sendingLog: null,
                contact: null,
                template,
                audience,
                groupSendingLog,
                group,
            };
        } else {
            // 2b. First pending send whose contact may be messaged. Opted-out contacts (STOP or unsubscribed) are
            // marked failed with a reason and skipped, so the campaign moves on (F25).
            for (;;) {
                const { data: sendingLog, error: logError } = await db
                    .from("whatsapp_sending_log")
                    .select("*")
                    .eq("campaign_id", campaign.id)
                    .eq("status", "pending")
                    .order("created_at", { ascending: true })
                    .limit(1)
                    .maybeSingle();

                if (logError || !sendingLog) {
                    if (logError) log.error("Error fetching sending log");
                    return { campaign, sendingLog: null, contact: null, template, audience, groupSendingLog: null, group: null };
                }

                // 3b. The recipient (sending_log.contact_id points at whatsapp_audience_contacts)
                const { data: contact, error: fullContactError } = await db
                    .from("whatsapp_audience_contacts")
                    .select("*")
                    .eq("id", sendingLog.contact_id)
                    .maybeSingle();

                if (fullContactError || !contact) {
                    if (fullContactError) log.error("Error fetching contact details");
                    return { campaign, sendingLog, contact: null, template, audience, groupSendingLog: null, group: null };
                }

                // each skip marks one pending row failed, so the loop ends
                if (contact.subscription_status === "unsubscribed" || (await isOptedOut(contact.phone_number))) {
                    const { error: skipError } = await db
                        .from("whatsapp_sending_log")
                        .update({ status: "failed", error_message: "Not sent: the contact opted out" })
                        .eq("id", sendingLog.id);
                    if (skipError) {
                        log.error(`Could not skip an opted-out contact: ${skipError.message}`);
                        return { campaign, sendingLog, contact: null, template, audience, groupSendingLog: null, group: null };
                    }
                    log.info(`Skipped ${contact.phone_number}: opted out`);
                    continue;
                }

                return {
                    campaign,
                    sendingLog,
                    contact,
                    template,
                    audience,
                    groupSendingLog: null,
                    group: null,
                };
            }
        }
    } catch (error) {
        log.error("Unexpected error in getOldestActiveCampaignWithContact");
        return { campaign: null, sendingLog: null, contact: null, template: null, audience: null, groupSendingLog: null, group: null };
    }
};
