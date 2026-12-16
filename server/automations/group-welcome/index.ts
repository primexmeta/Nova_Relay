import type { Client, GroupNotification } from "whatsapp-web.js";
import { log, sendMessageWithRetry } from "../../config";
import { getAutomation } from "../store";
import { insertAutoReplyLog } from "../../data/src/automation/autoReplyLog";
import { isExcludedNumber } from "../prompt-based/decide";
import { botIdForms, idFormsOf } from "../automod/ids";
import { normalizeGroupWelcomeConfig, type GroupWelcomeConfig } from "./config";

export * from "./config";

export const GROUP_WELCOME_KEY = "group_welcome";

export const loadGroupWelcomeAutomation = async (): Promise<{ enabled: boolean; config: GroupWelcomeConfig }> => {
    const row = await getAutomation(GROUP_WELCOME_KEY);
    return { enabled: !!row?.enabled, config: normalizeGroupWelcomeConfig(row?.config) };
};

const appliesTo = (config: GroupWelcomeConfig, chatId: string) => !config.groups.length || config.groups.some((g) => g.id === chatId);
const mentionOf = (id: string) => `@${id.split("@")[0] ?? id}`;
export const renderWelcome = (template: string, vars: Record<string, string>) => template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) => vars[k] ?? "");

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

    // the number itself joining is not welcomed; "@lid" ids are matched by their phone form too
    const bot = new Set(await botIdForms(client));
    const joined: string[] = [];
    for (const id of new Set(n.recipientIds ?? [])) {
        if (!id) continue;
        const forms = await idFormsOf(client, id);
        if (forms.some((f) => bot.has(f))) continue;
        if (forms.some((f) => f.endsWith("@c.us") && isExcludedNumber(f, config.excluded_numbers))) continue;
        joined.push(id);
    }
    if (!joined.length) return;

    const group = await groupName(client, n.chatId);
    for (const member of joined) {
        try {
            const text = renderWelcome(config.welcome_message, { member: mentionOf(member), group });
            await sendMessageWithRetry(client, n.chatId, text, { mentions: [member] });
            void insertAutoReplyLog({ platform: "whatsapp", contact_identifier: n.chatId, reply_type: "group_welcome", trigger_text: `${member} joined`, reply_text: text });
            log.info(`[GroupWelcome] welcomed ${member} in ${n.chatId}`);
        } catch (e) {
            log.error(`[GroupWelcome] ${n.chatId}: ${e instanceof Error ? e.message : e}`);
        }
    }
};
