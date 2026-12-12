// Mirror of server/inbox/store.ts row shapes (migration 00015).

/** WhatsApp runs on the QR-linked number only. */
export type Channel = "web"
export type Direction = "in" | "out"
export type MessageType = "text" | "image" | "video" | "audio" | "document" | "sticker" | "location" | "other"
export type MessageStatus = "received" | "pending" | "sent" | "delivered" | "read" | "failed"

export type Conversation = {
    id: string
    channel: Channel
    chat_id: string
    /** digits of the real number; null when WhatsApp has not shared it (private @lid contacts) */
    phone: string | null
    name: string | null
    last_message_text: string | null
    last_message_at: string | null
    last_message_direction: Direction | null
    unread_count: number
    status: "open" | "closed"
    labels: string[]
    blocked: boolean
}

export type Message = {
    id: string
    conversation_id: string
    channel: Channel
    chat_id: string
    direction: Direction
    type: MessageType
    body: string | null
    media_url: string | null
    media_mime: string | null
    status: MessageStatus
    wa_message_id: string | null
    client_ref: string | null
    sender_name: string | null
    error: string | null
    created_at: string
}

export const CONVERSATION_COLS = "id, channel, chat_id, phone, name, last_message_text, last_message_at, last_message_direction, unread_count, status, labels, blocked"

/** WhatsApp's per-type media limits; the composer checks these before uploading. */
export const MEDIA_LIMITS: Record<string, number> = { image: 5 * 1024 * 1024, sticker: 500 * 1024, video: 16 * 1024 * 1024, audio: 16 * 1024 * 1024, document: 100 * 1024 * 1024 }
export const mediaKindOfMime = (mime: string): "image" | "sticker" | "video" | "audio" | "document" => {
    const m = mime.toLowerCase()
    if (m === "image/webp") return "sticker"
    if (m.startsWith("image/")) return "image"
    if (m.startsWith("video/")) return "video"
    if (m.startsWith("audio/")) return "audio"
    return "document"
}
export const formatBytes = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)
export const MESSAGE_COLS = "id, conversation_id, channel, chat_id, direction, type, body, media_url, media_mime, status, wa_message_id, client_ref, sender_name, error, created_at"

export const CONVERSATION_PAGE = 60
export const MESSAGE_PAGE = 40

export const formatPhone = (phone: string | null | undefined) => (phone ? `+${phone}` : null)

export const displayName = (c: Pick<Conversation, "name" | "phone">) => c.name?.trim() || formatPhone(c.phone) || "Unknown contact"

export const initialsOf = (c: Pick<Conversation, "name" | "phone">) => {
    const n = c.name?.trim()
    if (!n) return c.phone ? c.phone.slice(-2) : "?"
    const parts = n.split(/\s+/)
    return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase()
}

/** "14:05" today, "Yesterday", "Mon", or "12 Oct" — like a phone's chat list. */
export const whenLabel = (iso: string | null) => {
    if (!iso) return ""
    const d = new Date(iso)
    const now = new Date()
    const sameDay = d.toDateString() === now.toDateString()
    if (sameDay) return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    const diff = (now.getTime() - d.getTime()) / 86_400_000
    if (diff < 2 && new Date(now.getTime() - 86_400_000).toDateString() === d.toDateString()) return "Yesterday"
    if (diff < 7) return d.toLocaleDateString([], { weekday: "short" })
    return d.toLocaleDateString([], { day: "numeric", month: "short" })
}

export const timeLabel = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })

export const dayLabel = (iso: string) => {
    const d = new Date(iso)
    const now = new Date()
    if (d.toDateString() === now.toDateString()) return "Today"
    if (new Date(now.getTime() - 86_400_000).toDateString() === d.toDateString()) return "Yesterday"
    return d.toLocaleDateString([], { day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" })
}

export const previewOf = (m: Pick<Message, "type" | "body">) => {
    if (m.body?.trim()) return m.body.trim()
    const label: Record<MessageType, string> = { text: "", image: "📷 Photo", video: "🎥 Video", audio: "🎤 Audio", document: "📄 Document", sticker: "Sticker", location: "📍 Location", other: "Message" }
    return label[m.type] || "Message"
}
