import { supabaseAdmin as supabase } from "../../../config";
import { log } from "../../../config";

export interface IncomingEmailData {
    email_id?: string;
    id?: string;
    from?: string;
    to?: string | string[];
    subject?: string;
    text?: string;
    html?: string;
    reply_to?: string | string[];
    cc?: string | string[];
    bcc?: string | string[];
    headers?: Record<string, string>;
    attachments?: any[];
    created_at?: string;
    [key: string]: any;
}

export interface StoredInboxEmail {
    id: string;
    resend_email_id: string;
    from_email: string | null;
    from_name: string | null;
    to_email: string | null;
    to_name: string | null;
    subject: string | null;
    text_content: string | null;
    html_content: string | null;
    received_at: string;
}

function parseEmailAddress(emailStr?: string): { name: string | null; email: string | null } {
    if (!emailStr) return { name: null, email: null };
    const match = emailStr.match(/^(.+?)\s*<(.+?)>$/);
    if (match) {
        return {
            name: (match[1] ?? "").trim().replace(/^["']|["']$/g, ""),
            email: (match[2] ?? "").trim().toLowerCase(),
        };
    }
    return { name: null, email: emailStr.trim().toLowerCase() };
}

/**
 * Store an incoming email (from Resend webhook or API) into the inbox_emails table.
 * Handles duplicate resend_email_id by updating existing record.
 */
export const storeIncomingEmail = async (emailData: IncomingEmailData): Promise<StoredInboxEmail> => {
    const resendEmailId = emailData.email_id ?? emailData.id;
    if (!resendEmailId) throw new Error("Missing email ID (email_id or id) in email data");

    log.info(`Storing incoming email ID: ${resendEmailId}`);

    const fromParsed = parseEmailAddress(emailData.from);

    let toParsed = { name: null as string | null, email: null as string | null };
    if (Array.isArray(emailData.to) && emailData.to.length > 0) {
        toParsed = parseEmailAddress(emailData.to[0] as string);
    } else if (typeof emailData.to === "string") {
        toParsed = parseEmailAddress(emailData.to);
    }

    const emailRecord = {
        resend_email_id: resendEmailId,
        from_email: fromParsed.email ?? null,
        from_name: fromParsed.name ?? null,
        to_email: toParsed.email ?? null,
        to_name: toParsed.name ?? null,
        subject: emailData.subject ?? null,
        text_content: emailData.text ?? null,
        html_content: emailData.html ?? null,
        reply_to: Array.isArray(emailData.reply_to)
            ? emailData.reply_to
            : emailData.reply_to
            ? [emailData.reply_to]
            : null,
        cc: Array.isArray(emailData.cc) ? emailData.cc : emailData.cc ? [emailData.cc] : null,
        bcc: Array.isArray(emailData.bcc) ? emailData.bcc : emailData.bcc ? [emailData.bcc] : null,
        headers: emailData.headers ?? null,
        attachments: emailData.attachments ? JSON.parse(JSON.stringify(emailData.attachments)) : null,
        raw_data: emailData,
        received_at: emailData.created_at
            ? new Date(emailData.created_at).toISOString()
            : new Date().toISOString(),
    };

    const { data, error } = await supabase
        .from("inbox_emails")
        .insert(emailRecord)
        .select()
        .single();

    if (error) {
        if (error.code === "23505") {
            // Duplicate — update existing
            const { data: existing, error: updateError } = await supabase
                .from("inbox_emails")
                .update({ ...emailRecord, updated_at: new Date().toISOString() })
                .eq("resend_email_id", resendEmailId)
                .select()
                .single();

            if (updateError) throw new Error(`Failed to update existing email: ${updateError.message}`);
            return existing as StoredInboxEmail;
        }
        throw new Error(`Failed to store incoming email: ${error.message}`);
    }

    log.success(`Stored incoming email: ${resendEmailId}`);
    return data as StoredInboxEmail;
};
