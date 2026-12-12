import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailPendingJob {
    id: string;
    campaign_id: string;
    contact_id: string;
    status: string;
    created_at: string;
    contact: {
        id: string;
        email: string;
        company_name: string | null;
        company_url: string | null;
        phone_number: string | null;
    };
    campaign: {
        id: string;
        status: string;
        delay_min_minutes: number | null;
        delay_max_minutes: number | null;
        template: {
            subject: string;
            body: string;
        } | null;
    } | null;
}

/**
 * Fetch up to 10 pending email jobs from email_sending_log,
 * joined with contact and campaign+template data.
 */
export const getEmailPendingJobs = async (): Promise<EmailPendingJob[]> => {
    const { data, error } = await supabase
        .from("email_sending_log")
        .select(`
            *,
            contact:contacts(id, email, company_name, company_url, phone_number),
            campaign:campaigns(*, template:templates(subject, body))
        `)
        .eq("status", "pending")
        .order("created_at", { ascending: true })
        .limit(10);

    if (error) {
        log.error(`Failed to fetch pending email jobs: ${error.message}`);
        throw new Error(`Failed to fetch pending email jobs: ${error.message}`);
    }

    return (data ?? []) as EmailPendingJob[];
};
