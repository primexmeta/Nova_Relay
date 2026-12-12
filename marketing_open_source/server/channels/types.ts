// A ChatSender is what an automation talks to. Two implementations:
//   web  — the QR-linked number through whatsapp-web.js (polls, groups, reactions)
//   meta — the WhatsApp Business Platform / Cloud API (1:1 only, interactive menus)
//
// Chat ids use the whatsapp-web.js shape on both channels: "<digits>@c.us" for a
// person, "<id>@g.us" for a group. The Meta sender strips the suffix when calling
// the Graph API, so automation code never has to know which channel it is on.

export type Channel = "web" | "meta";

export const CHANNELS: readonly Channel[] = ["web", "meta"];
export const isChannel = (v: unknown): v is Channel => v === "web" || v === "meta";

export interface SendOptions {
    /** reply-to; ignored where the channel can't quote */
    quotedMessageId?: string;
    /** ids to @mention (web only — on Meta the "@number" text is kept as is) */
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
     * Tap-to-choose menu: a poll on web, reply buttons / a list on Meta.
     * Returns the id to match the tap against; `id` is undefined when the channel had
     * to fall back to a plain numbered text menu (the automation then accepts typed numbers).
     */
    sendMenu(chatId: string, title: string, labels: string[], opts?: { multiple?: boolean }): Promise<SentMessage>;
    react(chatId: string, messageId: string, emoji: string): Promise<void>;
    /** sends a file the dashboard uploaded (bytes already in memory) */
    sendMediaBytes(chatId: string, file: { bytes: Uint8Array; mime: string; filename: string }, caption?: string): Promise<SentMessage>;
    /** block / unblock a contact on this channel */
    setBlocked(chatId: string, blocked: boolean): Promise<void>;
}

export const chatIdOf = (digitsOrId: string): string => {
    const s = digitsOrId.trim();
    if (s.includes("@")) return s;
    return `${s.replace(/\D/g, "")}@c.us`;
};

export const digitsOf = (chatId: string): string => (chatId.split("@")[0] ?? chatId).replace(/\D/g, "");

export const isGroupChat = (chatId: string) => chatId.endsWith("@g.us");
