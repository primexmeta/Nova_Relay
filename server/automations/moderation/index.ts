import type { Client, GroupChat } from "whatsapp-web.js";
import { env, log, sendMessageWithRetry } from "../../config";
import { insertAutoReplyLog } from "../../data";
import { getAiFor } from "../../../lib/ai/config";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { groupInfo } from "../lib/group-admins";
import { mentionOf, phoneOf, type GroupMessageEvent } from "../group-event";
import { normalizeModerationConfig, type ModerationConfig } from "./config";
import { addStrike, findBlockedWords, render, type StrikeData } from "./match";
import { classifyMessage, type AiVerdict } from "./classify";
import { hasAnyForm, idFormsOf, botAdminStatusAnyForm, isBotAdmin, phoneFormOf } from "../automod/ids";

export * from "./config";
export * from "./match";

export const MODERATION_KEY = "hate_speech_prevention";

export const loadModeration = async (): Promise<{ enabled: boolean; config: ModerationConfig }> => {
    const row = await getAutomation(MODERATION_KEY);
    return { enabled: !!row?.enabled, config: normalizeModerationConfig(row?.config) };
};

const appliesTo = (cfg: ModerationConfig, chatId: string) => cfg.groups.length === 0 || cfg.groups.some((g) => g.id === chatId);

export interface Violation {
    words: string[];
    ai: AiVerdict | null;
}

/** Words first (free, instant); the AI check only runs when no word matched. */
export const detect = async (cfg: ModerationConfig, text: string): Promise<Violation | null> => {
    const words = findBlockedWords(text, cfg.words, cfg.match, cfg.smart_match);
    if (words.length) return { words, ai: null };
    if (!cfg.ai.enabled) return null;
    const ai = await classifyMessage(text, cfg.ai.categories);
    return ai?.flagged ? { words: [], ai } : null;
};

const reasonOf = (v: Violation) => (v.words.length ? `blocked word: ${v.words.join(", ")}` : `AI: ${v.ai?.category ?? "flagged"} — ${v.ai?.reason ?? ""}`);

/** Group message. Returns true when it was acted on (other group automations then skip it). */
export const handleModerationMessage = async (client: Client, ev: GroupMessageEvent): Promise<boolean> => {
    const { enabled, config } = await loadModeration();
    if (!enabled || !appliesTo(config, ev.chatId) || (!config.words.length && !config.ai.enabled)) return false;

    const info = await groupInfo(client, ev.chatId).catch(() => null);
    if (config.exempt_admins && info && (await hasAnyForm(client, info.admins, ev.senderId))) return false;

    const violation = await detect(config, ev.body);
    if (!violation) return false;

    const vars = { mention: mentionOf(ev.senderId), name: ev.senderName ?? "", group: info?.name ?? "the group", limit: config.strikes.limit };
    // without admin rights WhatsApp only deletes the message on this phone, not for the group
    const botAdmin = info && (config.action !== "warn" || (config.strikes.enabled && config.strikes.remove_member)) ? await isBotAdmin(client, info) : null;
    let deleted = false;
    if (config.action !== "warn") {
        deleted = await ev.msg.delete(true).then(() => true).catch(() => false);
        if (botAdmin === false) {
            log.warning(`[Moderation] ${info?.name ?? ev.chatId}: the linked number is not a group admin, so messages cannot be deleted for everyone. Make it an admin.`);
        }
    }
    if (config.action !== "delete") {
        await sendMessageWithRetry(client, ev.chatId, render(config.warning, vars), { mentions: [ev.senderId] }).catch(() => {});
    }

    let strikes: StrikeData | null = null;
    let removed = false;
    let removeFailed = false;
    if (config.strikes.enabled) {
        const key = `strike:${ev.chatId}|${ev.senderId}`;
        strikes = addStrike(await getAutomationState<StrikeData>(MODERATION_KEY, key), Date.now(), config.strikes.window_hours);
        if (strikes.count >= config.strikes.limit && config.strikes.remove_member && botAdmin === false) {
            removeFailed = true;
            log.error(`[Moderation] Could not remove ${ev.senderId} from ${ev.chatId}: the linked number is not a group admin`);
        } else if (strikes.count >= config.strikes.limit && config.strikes.remove_member) {
            try {
                const chat = (await client.getChatById(ev.chatId)) as GroupChat;
                await chat.removeParticipants([ev.senderId]);
                removed = true;
                await sendMessageWithRetry(client, ev.chatId, render(config.strikes.final_warning, vars), { mentions: [ev.senderId] }).catch(() => {});
                strikes = { count: 0, since: Date.now() };
            } catch (e) {
                removeFailed = true;
                log.error(`[Moderation] Could not remove ${ev.senderId} from ${ev.chatId}: ${e instanceof Error ? e.message : e}`);
            }
        }
        await setAutomationState(MODERATION_KEY, key, strikes);
    }

    const summary = [
        config.action === "warn" ? "warned"
            : botAdmin === false ? "not deleted (the linked number is not a group admin)"
                : deleted ? "deleted" : "delete failed (is the bot a group admin?)",
        strikes && !removed ? `strike ${strikes.count}/${config.strikes.limit}` : "",
        removed ? "member removed" : "",
        removeFailed ? "could not remove member" : "",
    ].filter(Boolean).join(" · ");

    if (config.notify_admin.enabled && config.notify_admin.number.replace(/\D/g, "").length >= 8) {
        const admin = `${config.notify_admin.number.replace(/\D/g, "")}@c.us`;
        const phone = phoneFormOf(await idFormsOf(client, ev.senderId)) ?? phoneOf(ev.senderId);
        await sendMessageWithRetry(client, admin,
            `🚨 *Moderation* — ${info?.name ?? ev.chatId}\nFrom: ${ev.senderName ?? ""} (+${phone})\nReason: ${reasonOf(violation)}\nAction: ${summary}\n\nMessage:\n${ev.body.slice(0, 500)}`,
        ).catch(() => {});
    }

    await insertAutoReplyLog({
        platform: "whatsapp",
        contact_identifier: ev.chatId,
        reply_type: "moderation",
        trigger_text: `${ev.senderName ?? "+" + phoneOf(ev.senderId)}: ${ev.body.slice(0, 200)}`,
        reply_text: `${reasonOf(violation)} → ${summary}`,
    });
    log.info(`[Moderation] ${ev.chatId} ${ev.senderId}: ${reasonOf(violation)} → ${summary}`);
    return true;
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

/** Try a message against the (unsaved) config — nothing is deleted or sent. */
export const testModeration = async (rawConfig: unknown, text: string) => {
    const cfg = normalizeModerationConfig(rawConfig);
    const words = findBlockedWords(text, cfg.words, cfg.match, cfg.smart_match);
    let ai: AiVerdict | null = null;
    let ai_status: "off" | "skipped" | "checked" | "unavailable" = cfg.ai.enabled ? "skipped" : "off";
    if (!words.length && cfg.ai.enabled) {
        ai = await classifyMessage(text, cfg.ai.categories);
        ai_status = ai ? "checked" : "unavailable";
    }
    const flagged = words.length > 0 || !!ai?.flagged;
    return { flagged, words, ai, ai_status, action: flagged ? cfg.action : null };
};

/** Whether the bot can actually delete messages in each selected group. */
export const moderationGroupStatus = async (client: Client | null, rawConfig: unknown) => {
    const cfg = normalizeModerationConfig(rawConfig);
    const groups = await botAdminStatusAnyForm(client, cfg.groups);
    return { groups, ai_available: !!(await getAiFor("moderation")), whatsapp_ready: !!client };
};
