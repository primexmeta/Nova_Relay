// Chat media lives in Supabase Storage (bucket wa-media); rows only keep the public URL.

import { randomBytes } from "node:crypto";
import { supabaseAdmin as supabase, log } from "../config";
import { requireWorkspaceId } from "../config/src/workspace";

const BUCKET = "wa-media";

const extOf = (mime: string, filename?: string | null) => {
    const fromName = filename?.includes(".") ? filename.split(".").pop() : undefined;
    if (fromName && fromName.length <= 5) return fromName.toLowerCase();
    const map: Record<string, string> = {
        "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
        "video/mp4": "mp4", "video/3gpp": "3gp",
        "audio/ogg": "ogg", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/aac": "aac", "audio/amr": "amr",
        "application/pdf": "pdf",
    };
    return map[mime.split(";")[0]!] ?? "bin";
};

/** Uploads bytes and returns the public URL, or null when the upload failed. */
export const uploadMedia = async (bytes: Uint8Array, mime: string, keyHint: string, filename?: string | null): Promise<string | null> => {
    const safe = keyHint.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80);
    // The bucket is public, so the link is the only protection: a folder per workspace keeps one workspace from writing over
    // another's file, and the random part makes the address impossible to guess. Never overwrite.
    const path = `${requireWorkspaceId("media upload")}/${new Date().toISOString().slice(0, 10)}/${safe}-${randomBytes(8).toString("hex")}.${extOf(mime, filename)}`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, bytes, { contentType: mime.split(";")[0], upsert: false });
    if (error) {
        log.error(`[Inbox] media upload ${path}: ${error.message}`);
        return null;
    }
    return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
};

export const uploadBase64 = (data: string, mime: string, keyHint: string, filename?: string | null) =>
    uploadMedia(Buffer.from(data, "base64"), mime, keyHint, filename);
