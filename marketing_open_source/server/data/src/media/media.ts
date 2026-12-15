import { randomUUID } from "node:crypto";
import { getDb } from "../../../../lib/db";
import { fetchBytes, UnsafeUrlError } from "../../../../lib/safe-fetch";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { log } from "../../../config/src/logger";

// Template/campaign attachments, saved under DATA_DIR/files/whatsapp-media and served at /files/whatsapp-media/...

export const MEDIA_MAX_BYTES = 5 * 1024 * 1024;
export const MEDIA_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export interface SavedMedia {
    url: string;
    filename: string;
    mimetype: string;
    size: number;
}

const safeName = (name: string) => name.trim().replace(/[^a-zA-Z0-9._-]/g, "_") || "file";

/** Save bytes as a template attachment. Same size and type rules as the dashboard upload. */
export const saveMedia = async (
    file: { bytes: Uint8Array | Buffer; mimetype: string; filename?: string | null },
    folder = "templates"
): Promise<ServiceResult<SavedMedia>> => {
    const size = file.bytes.byteLength;
    if (size === 0) return errResult("invalid_input", "The file is empty");
    if (size > MEDIA_MAX_BYTES) return errResult("payload_too_large", "File size must be less than 5MB");
    if (!MEDIA_TYPES.includes(file.mimetype)) return errResult("invalid_input", `Invalid file type ${file.mimetype || "(unknown)"}; allowed: ${MEDIA_TYPES.join(", ")}`);
    const filename = safeName(file.filename || "file");
    const path = `${folder}/${Date.now()}-${randomUUID()}-${filename}`;
    const storage = getDb().storage.from("whatsapp-media");
    const { error } = await storage.upload(path, Buffer.from(file.bytes), { contentType: file.mimetype, upsert: false });
    if (error) return errResult("internal", `Saving the upload failed: ${error.message}`);
    return okResult({ url: storage.getPublicUrl(path).data.publicUrl, filename, mimetype: file.mimetype, size });
};

/** Download a public URL (no private or local addresses) and save it as a template attachment. */
export const saveMediaFromUrl = async (url: string, filename?: string): Promise<ServiceResult<SavedMedia>> => {
    if (!/^https?:\/\//i.test(String(url ?? ""))) return errResult("invalid_input", "url must start with http:// or https://");
    try {
        const got = await fetchBytes(url, MEDIA_MAX_BYTES);
        return saveMedia({ bytes: got.bytes, mimetype: got.mimetype, filename: filename || got.filename });
    } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        if (e instanceof UnsafeUrlError) return errResult(/too large/i.test(message) ? "payload_too_large" : "invalid_input", message);
        if (/^The file /.test(message)) return errResult("invalid_input", message);
        // network and library errors stay in the log; the caller gets a plain sentence
        log.warning(`[Media] download ${url}: ${message}`);
        return errResult("invalid_input", "Could not download a file from that URL.");
    }
};
