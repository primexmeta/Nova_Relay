import { log } from "../../config";
import { upsertConversationTag } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { classifyMessage } from "./extractor";
import { normalizeConversationTagsConfig, type ConversationTagsConfig } from "./config";

export * from "./config";

export const CONVERSATION_TAGS_KEY = "conversation_tags";

export interface ConversationTagsAutomation { enabled: boolean; channel: Channel; config: ConversationTagsConfig }

export const loadConversationTagsAutomation = async (): Promise<ConversationTagsAutomation> => {
    const row = await getAutomation(CONVERSATION_TAGS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeConversationTagsConfig(row?.config) };
};

const activeOn = (a: ConversationTagsAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;

/** Passive side effect, same shape as captureLead: never sends anything, never gates the reply. */
export const tagConversation = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    name?: string,
    preloaded?: ConversationTagsAutomation
): Promise<void> => {
    const automation = preloaded ?? (await loadConversationTagsAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return;

    const result = await classifyMessage(config, body, chatId);
    if (!result) return;
    await upsertConversationTag(chatId, name ?? null, result.sentiment, result.intent, body);
    log.info(`[ConversationTags] ${chatId}: ${result.sentiment}/${result.intent}`);
};
