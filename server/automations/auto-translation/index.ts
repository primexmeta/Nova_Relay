import { log } from "../../config";
import { insertAutoReplyLog } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { translateMessage } from "./extractor";
import { normalizeAutoTranslationConfig, type AutoTranslationConfig } from "./config";

export * from "./config";

export const AUTO_TRANSLATION_KEY = "auto_translation";

export interface AutoTranslationAutomation { enabled: boolean; channel: Channel; config: AutoTranslationConfig }

export const loadAutoTranslationAutomation = async (): Promise<AutoTranslationAutomation> => {
    const row = await getAutomation(AUTO_TRANSLATION_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeAutoTranslationConfig(row?.config) };
};

const activeOn = (a: AutoTranslationAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;
const inScope = (scope: AutoTranslationConfig["scope"], isGroup: boolean) => scope === "both" || (isGroup ? scope === "groups" : scope === "dms");

/**
 * Passive, like Lead Capture / Conversation Tags: never gates the reply below it. Sends a
 * translation only when the message isn't already in the target language, so a chat that's
 * already in that language never gets a second, redundant message.
 */
export const translateIncoming = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    isGroup: boolean,
    preloaded?: AutoTranslationAutomation,
    /** who wrote it; in a group this is the member, so "excluded numbers" can apply to them */
    senderId?: string
): Promise<void> => {
    const automation = preloaded ?? (await loadAutoTranslationAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || !inScope(config.scope, isGroup)) return;
    if (isExcludedNumber(senderId ?? chatId, config.excluded_numbers)) return;
    if (body.trim().length < 2) return;

    const result = await translateMessage(config.target_language, body, chatId);
    if (!result) return;

    try {
        await sender.sendText(chatId, `🌐 ${result.translated_text}`);
        await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "translation", trigger_text: body, reply_text: result.translated_text });
        log.info(`[AutoTranslation] ${chatId}: translated to ${config.target_language}`);
    } catch (e) {
        log.error(`[AutoTranslation] ${chatId}: ${e instanceof Error ? e.message : e}`);
    }
};
