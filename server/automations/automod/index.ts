import type { Client, GroupChat } from "whatsapp-web.js";
import { log, sendMessageWithRetry } from "../../config";
import { insertAutoReplyLog } from "../../data";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { groupInfo } from "../lib/group-admins";
import { mentionOf, phoneOf, type GroupMessageEvent } from "../group-event";
import { hasAnyForm, idFormsOf, botAdminStatusAnyForm, isBotAdmin, phoneFormOf } from "./ids";
import { addStrike, render, type StrikeData } from "../moderation/match";
import { anyRuleOn, normalizeAutomodConfig, type AutomodConfig } from "./config";
import {
    activityWindowMs, countMentionsInText, findViolation, isWhitelisted, pushActivity,
    type Activity, type AutomodMessage, type Violation,
} from "./rules";

export * from "./config";
export * from "./rules";

export const AUTOMOD_KEY = "automod";

export const loadAutomod = async (): Promise<{ enabled: boolean; config: AutomodConfig }> => {
    const row = await getAutomation(AUTOMOD_KEY);
    return { enabled: !!row?.enabled, config: normalizeAutomodConfig(row?.config) };
};

const appliesTo = (cfg: AutomodConfig, chatId: string) => cfg.groups.length === 0 || cfg.groups.some((g) => g.id === chatId);

// recent messages per member, for flood / duplicate — in memory, a restart just starts fresh
const activity = new Map<string, Activity>();
// one warning / strike / alert per member per rule per minute — a flood of 20 messages
// is still all deleted, but it's one strike, not twenty
const lastPunished = new Map<string, number>();
const COOLDOWN_MS = 60_000;

const sweep = (now: number, keepMs: number) => {
    if (activity.size < 5000 && lastPunished.size < 5000) return;
    for (const [k, a] of activity) if (!a.at.length || now - a.at[a.at.length - 1]! > keepMs) activity.delete(k);
    for (const [k, at] of lastPunished) if (now - at > COOLDOWN_MS) lastPunished.delete(k);
};

const messageOf = (ev: GroupMessageEvent): AutomodMessage => {
    const m = ev.msg;
    return {
        text: ev.body,
        type: String(m.type ?? "chat"),
        forwarded: !!m.isForwarded,
        forwarding_score: Number(m.forwardingScore ?? 0),
        mentions: Math.max(m.mentionedIds?.length ?? 0, countMentionsInText(ev.body)),
    };
};

/** Group message (text or media). Returns true when it was acted on (other group automations then skip it). */
export const handleAutomodMessage = async (client: Client, ev: GroupMessageEvent): Promise<boolean> => {
    const { enabled, config } = await loadAutomod();
    if (!enabled || !appliesTo(config, ev.chatId) || !anyRuleOn(config)) return false;
    if (isWhitelisted(config.whitelist, ev.senderId)) return false;
    // members in "@lid" groups have no phone in their id: check the phone form too
    if (config.whitelist.length && !ev.senderId.endsWith("@c.us")) {
        const forms = await idFormsOf(client, ev.senderId);
        if (forms.some((f) => f !== ev.senderId && isWhitelisted(config.whitelist, f))) return false;
    }

    const info = await groupInfo(client, ev.chatId).catch(() => null);
    if (config.exempt_admins && info && (await hasAnyForm(client, info.admins, ev.senderId))) return false;

    const now = Date.now();
    const keepMs = activityWindowMs(config);
    const member = `${ev.chatId}|${ev.senderId}`;
    const act = pushActivity(activity.get(member), ev.body, now, keepMs);
    activity.set(member, act);
    sweep(now, keepMs);

    const violation = findViolation(config, messageOf(ev), act, now);
    if (!violation) return false;

    const deletes = violation.action !== "warn";
    // without admin rights WhatsApp only deletes the message on this phone, not for the group
    const botAdmin = info && (deletes || config.strikes.remove_member) ? await isBotAdmin(client, info) : null;
    const deleted = deletes ? await ev.msg.delete(true).then(() => true).catch(() => false) : false;
    if (deletes && botAdmin === false) {
        log.warning(`[Automod] ${info?.name ?? ev.chatId}: the linked number is not a group admin, so messages cannot be deleted for everyone. Make it an admin.`);
    }

    const cooldownKey = `${member}|${violation.rule}`;
    if (now - (lastPunished.get(cooldownKey) ?? 0) < COOLDOWN_MS) return true;
    lastPunished.set(cooldownKey, now);

    const vars = { mention: mentionOf(ev.senderId), name: ev.senderName ?? "", group: info?.name ?? "the group", reason: violation.reason, limit: config.strikes.limit };
    if (violation.action !== "delete") {
        await sendMessageWithRetry(client, ev.chatId, render(config.warning, vars), { mentions: [ev.senderId] }).catch(() => {});
    }

    let strikes: StrikeData | null = null;
    let removed = false;
    let removeFailed = false;
    if (config.strikes.enabled) {
        const key = `strike:${member}`;
        strikes = addStrike(await getAutomationState<StrikeData>(AUTOMOD_KEY, key), now, config.strikes.window_hours);
        if (strikes.count >= config.strikes.limit && config.strikes.remove_member && botAdmin === false) {
            removeFailed = true;
            log.error(`[Automod] Could not remove ${ev.senderId} from ${ev.chatId}: the linked number is not a group admin`);
        } else if (strikes.count >= config.strikes.limit && config.strikes.remove_member) {
            try {
                const chat = (await client.getChatById(ev.chatId)) as GroupChat;
                await chat.removeParticipants([ev.senderId]);
                removed = true;
                await sendMessageWithRetry(client, ev.chatId, render(config.strikes.final_warning, vars), { mentions: [ev.senderId] }).catch(() => {});
                strikes = { count: 0, since: now };
            } catch (e) {
                removeFailed = true;
                log.error(`[Automod] Could not remove ${ev.senderId} from ${ev.chatId}: ${e instanceof Error ? e.message : e}`);
            }
        }
        await setAutomationState(AUTOMOD_KEY, key, strikes);
    }

    const summary = [
        !deletes ? "warned" : botAdmin === false ? "not deleted (the linked number is not a group admin)" : deleted ? "deleted" : "delete failed (is the bot a group admin?)",
        strikes && !removed ? `strike ${strikes.count}/${config.strikes.limit}` : "",
        removed ? "member removed" : "",
        removeFailed ? "could not remove member" : "",
    ].filter(Boolean).join(" · ");

    if (config.notify_admin.enabled && config.notify_admin.number.replace(/\D/g, "").length >= 8) {
        const admin = `${config.notify_admin.number.replace(/\D/g, "")}@c.us`;
        const phone = phoneFormOf(await idFormsOf(client, ev.senderId)) ?? phoneOf(ev.senderId);
        await sendMessageWithRetry(client, admin,
            `🛡️ *Automod* — ${info?.name ?? ev.chatId}\nFrom: ${ev.senderName ?? ""} (+${phone})\nRule: ${violation.rule} — ${violation.detail}\nAction: ${summary}${ev.body ? `\n\nMessage:\n${ev.body.slice(0, 500)}` : ""}`,
        ).catch(() => {});
    }

    await insertAutoReplyLog({
        platform: "whatsapp",
        contact_identifier: ev.chatId,
        reply_type: "automod",
        trigger_text: `${ev.senderName ?? "+" + phoneOf(ev.senderId)}: ${ev.body.slice(0, 200) || `(${ev.msg.type})`}`,
        reply_text: `${violation.rule}: ${violation.detail} → ${summary}`,
    });
    log.info(`[Automod] ${ev.chatId} ${ev.senderId}: ${violation.rule} (${violation.detail}) → ${summary}`);
    return true;
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface AutomodTestInput {
    text?: string;
    type?: string;
    forwarded?: boolean;
    frequent?: boolean;
    /** send the same message this many times in a row (1s apart) — to try flood / duplicate */
    times?: number;
}

/** Try a message against the (unsaved) config — nothing is deleted or sent. */
export const testAutomod = (rawConfig: unknown, input: AutomodTestInput): { violation: Violation | null; sent: number } => {
    const cfg = normalizeAutomodConfig(rawConfig);
    const text = String(input.text ?? "").slice(0, 70_000);
    const times = Math.min(50, Math.max(1, Math.round(Number(input.times) || 1)));
    const msg: AutomodMessage = {
        text,
        type: typeof input.type === "string" && input.type ? input.type : "chat",
        forwarded: !!input.forwarded || !!input.frequent,
        forwarding_score: input.frequent ? 5 : input.forwarded ? 1 : 0,
        mentions: countMentionsInText(text),
    };
    const start = Date.now();
    let act: Activity | undefined;
    for (let i = 0; i < times; i++) {
        const now = start + i * 1000;
        act = pushActivity(act, text, now, activityWindowMs(cfg));
        const violation = findViolation(cfg, msg, act, now);
        if (violation) return { violation, sent: i + 1 };
    }
    return { violation: null, sent: times };
};

/** Whether the bot can actually delete messages in each selected group. */
export const automodGroupStatus = async (client: Client | null, rawConfig: unknown) => {
    const cfg = normalizeAutomodConfig(rawConfig);
    return { groups: await botAdminStatusAnyForm(client, cfg.groups), whatsapp_ready: !!client };
};
