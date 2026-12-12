import { getIsClientReady, getWhatsAppClient } from "../config";
import { webSender } from "./web";
import { metaSender } from "./meta/sender";
import { isMetaConfigured } from "./meta/config";
import type { Channel, ChatSender } from "./types";

export * from "./types";
export { webSender } from "./web";
export { metaSender } from "./meta/sender";
export { META_API_KEY, isMetaConfigured, loadMetaConfig, normalizeMetaConfig, isMetaConfigValid, type MetaApiConfig } from "./meta/config";
export { getPhoneInfo, MetaApiError } from "./meta/api";
export { activeContacts, markSeen, recallMenu, sweepMetaState, META_WINDOW_MS } from "./meta/state";

/** The sender for a channel, or null when that channel isn't usable right now. */
export const senderForChannel = async (channel: Channel): Promise<ChatSender | null> => {
    if (channel === "meta") return (await isMetaConfigured()) ? metaSender() : null;
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    return client ? webSender(client) : null;
};

export const channelUnavailableMessage = (channel: Channel) =>
    channel === "meta" ? "Meta API is not connected (open “Meta API connection” on the automation page)" : "WhatsApp is not connected";
