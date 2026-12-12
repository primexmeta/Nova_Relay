import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface EmailInboxGroup {
    sender_email: string;
    sender_name: string | null;
    emails: any[];
    total_count: number;
    last_received_at: string;
}

/**
 * Get inbox emails from inbox_emails table, grouped by sender email address.
 */
export const getEmailInboxGroupedBySender = async (options: {
    toEmail?: string;
    limit?: number;
    offset?: number;
} = {}): Promise<EmailInboxGroup[]> => {
    const { toEmail, limit = 50, offset = 0 } = options;

    let query = supabase
        .from("inbox_emails")
        .select("*")
        .order("received_at", { ascending: false });

    if (toEmail) {
        query = query.eq("to_email", toEmail.toLowerCase());
    }

    const { data, error } = await query.range(offset, offset + limit - 1);

    if (error) {
        log.error(`Failed to fetch inbox emails: ${error.message}`);
        throw new Error(`Failed to fetch inbox emails: ${error.message}`);
    }

    const grouped: Record<string, EmailInboxGroup> = {};

    for (const email of data ?? []) {
        const senderEmail = email.from_email as string;
        if (!grouped[senderEmail]) {
            grouped[senderEmail] = {
                sender_email: senderEmail,
                sender_name: email.from_name ?? null,
                emails: [],
                total_count: 0,
                last_received_at: email.received_at,
            };
        }
        grouped[senderEmail].emails.push(email);
        grouped[senderEmail].total_count++;
    }

    return Object.values(grouped)
        .map((group) => ({
            ...group,
            emails: group.emails.sort(
                (a, b) => new Date(b.received_at).getTime() - new Date(a.received_at).getTime()
            ),
            last_received_at: group.emails[0]?.received_at ?? group.last_received_at,
        }))
        .sort(
            (a, b) =>
                new Date(b.last_received_at).getTime() - new Date(a.last_received_at).getTime()
        );
};
