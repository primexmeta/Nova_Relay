'use server';

import { Resend } from 'resend';
import { workspaceAdmin } from "@/lib/supabase/admin"
import { createClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/require-user';

// Workspace-pinned service-role client: see lib/supabase/admin.ts
const createSupabaseAdminClient = () => workspaceAdmin()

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

// The storage token is attached to the attachment request, so the URL must
// point at our own Vercel Blob store and nowhere else.
function assertOwnBlobUrl(url: string, name: string) {
  let parsed: URL | null = null;
  try {
    parsed = new URL(url);
  } catch {
    // handled below
  }

  const storeId = process.env.BLOB_READ_WRITE_TOKEN?.match(
    /^vercel_blob_rw_([A-Za-z0-9]+)_/,
  )?.[1]?.toLowerCase();

  const isOwnBlob =
    parsed !== null &&
    parsed.protocol === 'https:' &&
    parsed.hostname.endsWith('.blob.vercel-storage.com') &&
    (!storeId || parsed.hostname.startsWith(`${storeId}.`));

  if (!isOwnBlob) {
    throw new Error(`Attachment "${name}" is not a file uploaded through this app.`);
  }
}

async function fetchAttachment(url: string, name: string) {
  assertOwnBlobUrl(url, name);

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
  await requireUser();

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