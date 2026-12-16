import type { Message } from "whatsapp-web.js";

/** A new text message in a group, as handed to group automations. */
export interface GroupMessageEvent {
    chatId: string;
    senderId: string;
    senderName?: string;
    body: string;
    msg: Message;
}

export const phoneOf = (id: string) => id.split("@")[0] ?? id;
export const mentionOf = (id: string) => `@${phoneOf(id)}`;
