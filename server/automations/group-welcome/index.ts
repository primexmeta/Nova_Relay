import type { Client, GroupNotification } from "whatsapp-web.js";
import { log, sendMessageWithRetry } from "../../config";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { normalizeGroupWelcomeConfig, type GroupWelcomeConfig } from "./config";

export * from "./config";

export const GROUP_WELCOME_KEY = "group_welcome";

export const loadGroupWelcomeAutomation = async (): Promise<{ enabled: boolean; config: GroupWelcomeConfig }> => {
    const row = await getAutomation(GROUP_WELCOME_KEY);
    return { enabled: !!row?.enabled, config: normalizeGroupWelcomeConfig(row?.config) };
};

const appliesTo = (config: GroupWelcomeConfig, chatId: string) => !config.groups.length || config.groups.some((g) => g.id === chatId);
const mentionOf = (id: string) => `@${id.split("@")[0] ?? id}`;
const render = (template: string, vars: Record<string, string>) => template.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? "");

const groupName = async (client: Client, chatId: string): Promise<string> => {
    try {
        return (await client.getChatById(chatId)).name || "the group";
    } catch {
        return "the group";
    }
};

/**
 * Welcomes whoever just joined, however they joined (link or added) -- unlike Invite
 * Tracker, which only credits the inviter and only for adds, not link joins.
 */
export const handleGroupWelcome = async (client: Client, n: GroupNotification): Promise<void> => {
    const { enabled, config } = await loadGroupWelcomeAutomation();
    if (!enabled || !appliesTo(config, n.chatId)) return;

    const botId = client.info?.wid?._serialized ?? null;
    const joined = (n.recipientIds ?? []).filter((id) => id !== botId && !isExcludedNumber(id, config.excluded_numbers));
    if (!joined.length) return;

    const group = await groupName(client, n.chatId);
    for (const member of joined) {
        try {
            const text = render(config.welcome_message, { member: mentionOf(member), group });
            await sendMessageWithRetry(client, n.chatId, text, { mentions: [member] });
            log.info(`[GroupWelcome] welcomed ${member} in ${n.chatId}`);
        } catch (e) {
            log.error(`[GroupWelcome] ${n.chatId}: ${e instanceof Error ? e.message : e}`);
        }
    }
};
