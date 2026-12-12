import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// Uploaded media (campaign/template attachments) lives in a public Supabase Storage bucket, so
// WhatsApp can fetch it by URL. Server-only: this uses the service-role key.

export const mediaBucket = () => process.env.WHATSAPP_MEDIA_BUCKET || 'whatsapp-media';

let client: SupabaseClient | null = null;
const storageClient = (): SupabaseClient => {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set to upload media.');
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
};

export function sanitizeFilename(filename: string) {
  const safeName = filename.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return safeName || 'file';
}

/** Uploads one file to the media bucket under `folder/` and returns its public URL. */
export async function uploadToMediaBucket(file: File, folder = 'uploads'): Promise<string> {
  const path = `${folder}/${Date.now()}-${crypto.randomUUID()}-${sanitizeFilename(file.name)}`;
  const storage = storageClient().storage.from(mediaBucket());
  const { error } = await storage.upload(path, file, {
    contentType: file.type || undefined,
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw new Error(`Upload to storage bucket "${mediaBucket()}" failed: ${error.message}`);
  return storage.getPublicUrl(path).data.publicUrl;
}
