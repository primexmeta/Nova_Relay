import { getWhatsAppClient, log } from "../../config";
import { upsertWhatsAppChatMessage } from "../../data";
import { formatPhoneNumber } from "./templateUtils";
import { messageText } from "../../../lib/inbox/message-text";

export interface ChatHistoryMessage {
    id: string;
    fromMe: boolean;
    body: string | null;
    timestamp: number; // unix seconds
    type: string;
}

/**
 * Fetches the last `limit` messages (sent + received) from a WhatsApp chat
 * using whatsapp-web.js, syncs any new ones to whatsapp_inbox_messages,
 * and returns them sorted oldest → newest.
 *
 * This captures messages sent from the user's real phone too — not just bot messages —
 * providing a complete conversation history for AI-based automations.
 *
 * @param phoneNumber - Contact's phone number in E.164 or local format (e.g. +919876543210)
 * @param limit       - Max messages to fetch (default: 20, returns all if fewer exist)
 */
export const syncAndGetChatHistory = async (
    phoneNumber: string,
    limit: number = 20
): Promise<ChatHistoryMessage[]> => {
    const client = getWhatsAppClient();
    if (!client) {
        log.error("WhatsApp client not initialized — cannot fetch chat history");
        return [];
    }

    const chatId = formatPhoneNumber(phoneNumber);

    let chat;
    try {
        chat = await client.getChatById(chatId);
    } catch (error) {
        log.error(`Chat not found for ${phoneNumber}: ${error instanceof Error ? error.message : String(error)}`);
        return [];
    }

    let rawMessages;
    try {
        rawMessages = await chat.fetchMessages({ limit });
    } catch (error) {
        log.error(`Failed to fetch messages for ${phoneNumber}: ${error instanceof Error ? error.message : String(error)}`);
        return [];
    }

    log.info(`Fetched ${rawMessages.length} messages for ${phoneNumber}, syncing to DB...`);

    const myNumber = client.info?.wid?.user
        ? `${client.info.wid.user}@c.us`
        : "me";

    const history: ChatHistoryMessage[] = [];

    for (const msg of rawMessages) {
        const waMessageId = msg.id._serialized;

        // Sync to DB — skips if already present
        await upsertWhatsAppChatMessage({
            wa_message_id: waMessageId,
            contact_number: chatId,
            message_body: messageText(msg),
            from_me: msg.fromMe,
            timestamp: new Date(msg.timestamp * 1000).toISOString(),
            raw_data: {
                id: waMessageId,
                from: msg.from,
                to: msg.to,
                from_me: msg.fromMe,
                type: msg.type,
                timestamp: msg.timestamp,
                my_number: myNumber,
            },
        });

        history.push({
            id: waMessageId,
            fromMe: msg.fromMe,
            body: messageText(msg),
            timestamp: msg.timestamp,
            type: msg.type,
        });
    }

    // Return oldest → newest
    return history.sort((a, b) => a.timestamp - b.timestamp);
};
