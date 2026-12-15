import fs from "node:fs";
import path from "node:path";
import { MessageMedia } from "whatsapp-web.js";
import { fetchBytes } from "./safeFetch";
import { fileForUrl } from "../../../lib/db/files";

const MIME: Record<string, string> = {
    jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
    mp4: "video/mp4", "3gp": "video/3gpp", ogg: "audio/ogg", mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac",
    pdf: "application/pdf",
};

/**
 * Replaces MessageMedia.fromUrl. A file this app stores (/files/..., any host) is read from disk; any other URL a
 * customer supplied (a template's media URL, a command, an API call) is downloaded through safeFetch, so it can never
 * be pointed at the server's own network, and is size-capped.
 */
export const mediaFromUrl = async (url: string): Promise<MessageMedia> => {
    const local = fileForUrl(url);
    if (local && fs.existsSync(local)) {
        const name = path.basename(local);
        const ext = path.extname(local).slice(1).toLowerCase();
        return new MessageMedia(MIME[ext] ?? "application/octet-stream", fs.readFileSync(local).toString("base64"), name);
    }
    const { bytes, mimetype, filename } = await fetchBytes(url);
    return new MessageMedia(mimetype, Buffer.from(bytes).toString("base64"), filename ?? undefined);
};
