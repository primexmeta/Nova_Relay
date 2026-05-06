'use server';

import { Resend } from 'resend';
import { createClient } from '@supabase/supabase-js';

const createSupabaseAdminClient = () =>
  createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

async function getFromEmail(): Promise<string> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from('settings')
    .select('value, email_display_name, email_user, email_domain')
    .eq('key', 'from_email')
    .single();

  if (data?.email_user && data?.email_domain) {
    const displayName = data.email_display_name || '';
    return displayName
      ? `${displayName} <${data.email_user}@${data.email_domain}>`
      : `${data.email_user}@${data.email_domain}`;
  }

  return data?.value || process.env.FROM_EMAIL || '';
}

async function getResendApiKey(): Promise<string> {
  const supabase = createSupabaseAdminClient();
  const { data } = await supabase
    .from('settings')
    .select('value')
    .eq('key', 'resend_api_key')
    .single();

  return data?.value || process.env.RESEND_API_KEY || '';
}

async function fetchAttachment(url: string, name: string) {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${process.env.BLOB_READ_WRITE_TOKEN}`,
    },
  });

  if (!res.ok) {
    throw new Error(`Failed to fetch file "${name}" from storage.`);
  }

  const buffer = Buffer.from(await res.arrayBuffer());
  const contentType = res.headers.get('content-type') || 'application/octet-stream';

  return {
    filename: name,
    content: buffer.toString('base64'),
    content_type: contentType,
  };
}

export async function sendEmail({
  to,
  cc,
  subject,
  text,
  files,
}: {
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  files: { url: string; name: string }[];
}) {
  const [fromEmail, resendApiKey] = await Promise.all([
    getFromEmail(),
    getResendApiKey(),
  ]);

  if (!fromEmail) throw new Error('From email is not configured in Settings.');
  if (!resendApiKey) throw new Error('Resend API key is not configured in Settings.');

  const resend = new Resend(resendApiKey);

  const attachments = await Promise.all(
    files.map(({ url, name }) => fetchAttachment(url, name)),
  );

  const data = await resend.emails.send({
    from: fromEmail,
    to,
    cc,
    subject,
    text,
    attachments,
  });

  return data;
}