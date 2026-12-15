import { getIsClientReady, getWhatsAppClient } from "../config";
import { webSender } from "./web";
import type { Channel, ChatSender } from "./types";

export * from "./types";
export { webSender } from "./web";

/**
 * The sender for an automation, or null when WhatsApp isn't connected right now.
 * WhatsApp is reached only through the QR-linked number, so every channel value
 * resolves to the web sender.
 */
export const senderForChannel = async (_channel: Channel = "web"): Promise<ChatSender | null> => {
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    return client ? webSender(client) : null;
};

export const channelUnavailableMessage = (_channel: Channel = "web") => "WhatsApp is not connected";
