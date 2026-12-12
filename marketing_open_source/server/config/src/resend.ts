import { Resend } from "resend";
import { env } from "./env";
import { log } from "./logger";

let resendClient: Resend | null = null;

/**
 * Initialize Resend client
 */
export const initializeResend = (): Resend => {
    if (resendClient) {
        return resendClient;
    }

    resendClient = new Resend(env.resendApiKey);
    log.success("Resend client initialized");
    return resendClient;
};

/**
 * Get Resend client instance
 */
export const getResendClient = (): Resend | null => {
    return resendClient;
};

export interface SendEmailOptions {
    from: string;
    to: string | string[];
    subject: string;
    html?: string;
    text?: string;
    replyTo?: string;
}

/**
 * Send email using Resend
 * @param options - Email options
 * @returns Email response or null on error
 */
export const sendEmail = async (options: SendEmailOptions): Promise<any> => {
    try {
        const client = getResendClient();
        
        if (!client) {
            log.error("Resend client not initialized");
            return null;
        }

        const emailPayload: any = {
            from: options.from,
            to: options.to,
            subject: options.subject,
        };

        if (options.html) emailPayload.html = options.html;
        if (options.text) emailPayload.text = options.text;
        if (options.replyTo) emailPayload.replyTo = options.replyTo;

        const { data, error } = await client.emails.send(emailPayload);

        if (error) {
            log.error(`Error sending email: ${error.message}`);
            return null;
        }

        log.success(`Email sent successfully: ${data?.id}`);
        return data;
    } catch (error) {
        log.error(`Unexpected error sending email: ${error instanceof Error ? error.message : String(error)}`);
        return null;
    }
};

/**
 * Fetch a single received email by ID from Resend API.
 * Used after receiving a webhook to get full email content (html, text, headers).
 */
export const fetchReceivedEmailById = async (emailId: string): Promise<any> => {
    const client = getResendClient();
    if (!client) throw new Error("Resend client not initialized");

    log.info(`Fetching received email content for ID: ${emailId}`);
    const { data, error } = await (client.emails as any).receiving.get(emailId);

    if (error) {
        throw new Error(`Resend API error: ${(error as any).message ?? JSON.stringify(error)}`);
    }
    if (!data) throw new Error("No data returned from Resend API");

    if (!data.id) data.id = emailId;

    log.success(`Fetched received email: ${data?.subject ?? "No subject"}`);
    return data;
};

/**
 * Fetch all received emails from Resend API using cursor-based pagination.
 */
export const fetchReceivedEmails = async (options: { limit?: number } = {}): Promise<any[]> => {
    const client = getResendClient();
    if (!client) throw new Error("Resend client not initialized");

    const { limit = 100 } = options;
    const allEmails: any[] = [];
    let afterCursor: string | null = null;
    let hasMore = true;
    let pageCount = 0;
    const maxPages = 50;

    log.info(`Fetching received emails from Resend (up to ${limit} per page)...`);

    const apiKey = env.resendApiKey;

    while (hasMore && pageCount < maxPages) {
        pageCount++;
        let data: any;

        // Try SDK method first
        try {
            const params: any = { limit };
            if (afterCursor) params.after = afterCursor;
            const result = await (client.emails as any).receiving.list(params);
            if (result.error) throw result.error;
            data = result.data ?? result;
        } catch {
            // Fallback to direct HTTP call
            let url = `https://api.resend.com/receiving/emails?limit=${limit}`;
            if (afterCursor) url += `&after=${afterCursor}`;

            const response = await fetch(url, {
                method: "GET",
                headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
            });

            if (!response.ok) {
                if (response.status === 404) break;
                const errorText = await response.text();
                throw new Error(`Resend API error: ${response.status} - ${errorText}`);
            }
            data = await response.json();
        }

        const emails: any[] = data?.data ?? [];
        if (emails.length === 0) break;

        allEmails.push(...emails);
        hasMore = data?.has_more === true;
        afterCursor = hasMore && emails.length > 0 ? emails[emails.length - 1].id : null;
    }

    log.success(`Fetched ${allEmails.length} received emails from Resend`);
    return allEmails;
};
