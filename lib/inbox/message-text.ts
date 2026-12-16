// whatsapp-web.js puts a photo's or video's JPEG thumbnail, base64-encoded, in `body` when the message has no caption.
// That is not text: shown as a chat preview it reads "/9j/4AAQSkZJRg...", and handed to an automation it is noise.

const MEDIA_TYPES = new Set(["image", "video", "sticker", "document", "audio", "ptt"])

/** A long run of base64 with no spaces: an encoded file, not something a person wrote. */
export const looksLikeBase64 = (s: string): boolean => s.length >= 64 && !/\s/.test(s) && /^[A-Za-z0-9+/]+={0,2}$/.test(s)

type MessageLike = { body?: string | null; type?: unknown; hasMedia?: boolean; _data?: unknown }

/** The words of a WhatsApp message: the caption for media, the body otherwise; null when there are none. */
export const messageText = (msg: MessageLike): string | null => {
    const body = typeof msg.body === "string" ? msg.body : ""
    if (msg.hasMedia || MEDIA_TYPES.has(String(msg.type))) {
        const caption = (msg._data as { caption?: unknown } | undefined)?.caption
        if (typeof caption === "string" && caption.trim()) return caption
        return body && !looksLikeBase64(body) ? body : null
    }
    return body || null
}
