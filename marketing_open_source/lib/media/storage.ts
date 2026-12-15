import { getDb } from '@/lib/db';

// Uploaded media (campaign/template attachments) lives in the files folder (DATA_DIR/files/whatsapp-media), served at
// /files/whatsapp-media/..., so the dashboard shows it and the server can send it to WhatsApp. Server-only.

export const mediaBucket = () => 'whatsapp-media';

export function sanitizeFilename(filename: string) {
  const safeName = filename.trim().replace(/[^a-zA-Z0-9._-]/g, '_');
  return safeName || 'file';
}

/** Saves one file under `folder/` and returns its URL. */
export async function uploadToMediaBucket(file: File, folder = 'uploads'): Promise<string> {
  const path = `${folder}/${Date.now()}-${crypto.randomUUID()}-${sanitizeFilename(file.name)}`;
  const storage = getDb().storage.from(mediaBucket());
  const { error } = await storage.upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(`Saving the upload failed: ${error.message}`);
  return storage.getPublicUrl(path).data.publicUrl;
}
