// Chat media lives in the files folder (DATA_DIR/files/whatsapp-media); rows only keep its /files/... URL.

import { randomBytes } from "node:crypto";
import { db, log } from "../config";

const BUCKET = "whatsapp-media";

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
    // The bucket is public, so the link is the only protection: the random part makes the address impossible to
    // guess. Never overwrite.
    const path = `inbox/${new Date().toISOString().slice(0, 10)}/${safe}-${randomBytes(8).toString("hex")}.${extOf(mime, filename)}`;
    const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: mime.split(";")[0], upsert: false });
    if (error) {
        log.error(`[Inbox] media upload ${path}: ${error.message}`);
        return null;
    }
    return db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
};

export const uploadBase64 = (data: string, mime: string, keyHint: string, filename?: string | null) =>
    uploadMedia(Buffer.from(data, "base64"), mime, keyHint, filename);

/** Which WhatsApp media kind a MIME type is sent as (webp images go as stickers). */
export const mediaKindOfMime = (mime: string): "image" | "sticker" | "video" | "audio" | "document" => {
    const m = mime.toLowerCase();
    if (m === "image/webp") return "sticker";
    if (m.startsWith("image/")) return "image";
    if (m.startsWith("video/")) return "video";
    if (m.startsWith("audio/")) return "audio";
    return "document";
};
