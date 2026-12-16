// A ChatSender is what an automation talks to. The only implementation is
//   web — the QR-linked number through whatsapp-web.js (polls, groups, reactions)
//
// Chat ids use the whatsapp-web.js shape: "<digits>@c.us" for a person, "<id>@g.us"
// for a group.

export type Channel = "web";

export const CHANNELS: readonly Channel[] = ["web"];
export const isChannel = (v: unknown): v is Channel => v === "web";

export interface SendOptions {
    /** reply-to; ignored where the channel can't quote */
    quotedMessageId?: string;
    /** ids to @mention */
    mentions?: string[];
}

export interface SentMessage {
    /** channel message id; used to match later replies / taps */
    id?: string;
}

export interface ChatSender {
    readonly channel: Channel;
    sendText(chatId: string, text: string, opts?: SendOptions): Promise<SentMessage>;
    /** downloads/links a file by URL; falls back to the caption as text when the media can't be sent */
    sendMediaUrl(chatId: string, url: string, caption?: string): Promise<SentMessage>;
    /**
     * Tap-to-choose menu (a WhatsApp poll).
     * Returns the id to match the tap against; `id` is undefined when the sender had
     * to fall back to a plain numbered text menu (the automation then accepts typed numbers).
     */
    sendMenu(chatId: string, title: string, labels: string[], opts?: { multiple?: boolean }): Promise<SentMessage>;
    react(chatId: string, messageId: string, emoji: string): Promise<void>;
    /** sends a file the dashboard uploaded (bytes already in memory) */
    sendMediaBytes(chatId: string, file: { bytes: Uint8Array; mime: string; filename: string }, caption?: string, opts?: SendOptions & { voice?: boolean; sticker?: boolean }): Promise<SentMessage>;
    /** block / unblock a contact */
    setBlocked(chatId: string, blocked: boolean): Promise<void>;
}

export const chatIdOf = (digitsOrId: string): string => {
    const s = digitsOrId.trim();
    if (s.includes("@")) return s;
    return `${s.replace(/\D/g, "")}@c.us`;
};

export const digitsOf = (chatId: string): string => (chatId.split("@")[0] ?? chatId).replace(/\D/g, "");

export const isGroupChat = (chatId: string) => chatId.endsWith("@g.us");
