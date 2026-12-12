import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";
import type { SmsAudience } from "./getSmsAudiences";

export type SmsCampaignStatus = "active" | "inactive" | "completed" | "paused" | "scheduled";
export type SmsSendingStatus = "pending" | "sent" | "failed" | "delivered";

export interface SmsCampaign {
    id: string;
    name: string;
    audience_id: string | null;
    template_id: string | null;
    status: SmsCampaignStatus;
    delay_min_minutes: number;
    delay_max_minutes: number;
    sent_at: string | null;
    created_at: string;
    updated_at: string;
}

export interface SmsContact {
    id: string;
    phone_number: string;
    name: string | null;
    company_name: string | null;
    audience_id: string | null;
    status: string | null;
    subscription_status: string;
    source: string | null;
    custom_fields: Record<string, any> | null;
    created_at: string;
}

export interface SmsSendingLog {
    id: string;
    campaign_id: string;
    contact_id: string;
    status: SmsSendingStatus;
    message_sid: string | null;
    sent_at: string | null;
    delivered_at: string | null;
    error_message: string | null;
    created_at: string;
    updated_at: string;
}

export interface SmsTemplate {
    id: string;
    name: string;
    message_body: string | null;
    description: string | null;
    status: string | null;
    created_at: string;
    updated_at: string;
}

export interface OldestActiveSmsCampaignResponse {
    campaign: SmsCampaign | null;
    sendingLog: SmsSendingLog | null;
    contact: SmsContact | null;
    template: SmsTemplate | null;
    audience: SmsAudience | null;
}

/**
 * Gets the oldest active SMS campaign with its first pending contact.
 */
export const getOldestActiveSmsCampaignWithContact = async (): Promise<OldestActiveSmsCampaignResponse> => {
    const empty: OldestActiveSmsCampaignResponse = {
        campaign: null, sendingLog: null, contact: null, template: null, audience: null,
    };

    try {
        const { data: campaignData, error: campaignError } = await supabase
            .from("sms_campaigns")
            .select(`*, sms_templates(*), sms_audiences(*)`)
            .eq("status", "active")
            .order("created_at", { ascending: true })
            .limit(1)
            .single();

        if (campaignError || !campaignData) {
            if (campaignError && campaignError.code !== "PGRST116") {
                log.error("Error fetching SMS campaign");
            }
            return empty;
        }

        const { sms_templates, sms_audiences, ...campaign } = campaignData as any;
        const template: SmsTemplate | null = sms_templates ?? null;
        const audience: SmsAudience | null = sms_audiences ?? null;

        const { data: sendingLog, error: logError } = await supabase
            .from("sms_sending_log")
            .select("*")
            .eq("campaign_id", campaign.id)
            .eq("status", "pending")
            .order("created_at", { ascending: true })
            .limit(1)
            .single();

        if (logError || !sendingLog) {
            if (logError && logError.code !== "PGRST116") {
                log.error("Error fetching SMS sending log");
            }
            return { campaign, sendingLog: null, contact: null, template, audience };
        }

        const { data: contact, error: contactError } = await supabase
            .from("sms_contacts")
            .select("*")
            .eq("id", (sendingLog as any).contact_id)
            .single();

        if (contactError || !contact) {
            if (contactError && contactError.code !== "PGRST116") {
                log.error("Error fetching SMS contact");
            }
            return { campaign, sendingLog: sendingLog as SmsSendingLog, contact: null, template, audience };
        }

        return {
            campaign: campaign as SmsCampaign,
            sendingLog: sendingLog as SmsSendingLog,
            contact: contact as SmsContact,
            template,
            audience,
        };
    } catch (error) {
        log.error(`Unexpected error in getOldestActiveSmsCampaignWithContact: ${error instanceof Error ? error.message : String(error)}`);
        return empty;
    }
};
