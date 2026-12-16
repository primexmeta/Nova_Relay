import { log } from "../../config";
import {
    advanceDripEnrollment, enrollInDrip, getDripEnrollment, getDueDripEnrollments, insertAutoReplyLog,
} from "../../data";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { senderForChannel } from "../../channels";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { normalizeDripCampaignsConfig, type DripCampaignsConfig } from "./config";

export * from "./config";

export const DRIP_CAMPAIGNS_KEY = "drip_campaigns";

export interface DripCampaignsAutomation { enabled: boolean; channel: Channel; config: DripCampaignsConfig }

export const loadDripCampaignsAutomation = async (): Promise<DripCampaignsAutomation> => {
    const row = await getAutomation(DRIP_CAMPAIGNS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeDripCampaignsConfig(row?.config) };
};

const activeOn = (a: DripCampaignsAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;

const matchesTrigger = (config: DripCampaignsConfig, body: string): boolean => {
    if (config.trigger === "always") return true;
    const lower = body.toLowerCase();
    return config.trigger_keywords.some((k) => k.trim() && lower.includes(k.trim().toLowerCase()));
};

/**
 * Passive, like Lead Capture: enrolls a chat the first time it matches, never again (an
 * existing row of any status -- active, completed, or stopped -- means "already handled").
 */
export const enrollInDripCampaign = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    name?: string,
    preloaded?: DripCampaignsAutomation
): Promise<void> => {
    const automation = preloaded ?? (await loadDripCampaignsAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers) || !config.steps.length) return;
    if (!matchesTrigger(config, body)) return;

    const existing = await getDripEnrollment(chatId);
    if (existing) return;

    await enrollInDrip(chatId, name ?? null, config.steps[0]!.delay_hours);
    log.info(`[DripCampaigns] ${chatId}: enrolled`);
};

/** Runs once a minute from the ticker: sends whichever step is due for each active enrollment. */
export const tickDripCampaigns = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadDripCampaignsAutomation();
    if (!enabled || !config.steps.length) return;
    const sender = await senderForChannel(channel);
    if (!sender) return;

    const due = await getDueDripEnrollments(now.toISOString());
    for (const enrollment of due) {
        const step = config.steps[enrollment.current_step];
        if (!step) {
            // config shrank after enrollment -- nothing left to send, just close it out
            await advanceDripEnrollment(enrollment.id, enrollment.current_step, null);
            continue;
        }
        // opted out (STOP or unsubscribed): end the sequence without sending
        if (await isOptedOut(enrollment.chat_id)) {
            await advanceDripEnrollment(enrollment.id, enrollment.current_step, null);
            continue;
        }
        try {
            await sender.sendText(enrollment.chat_id, step.message);
            const nextStep = config.steps[enrollment.current_step + 1];
            const nextSendAt = nextStep ? new Date(now.getTime() + nextStep.delay_hours * 3_600_000).toISOString() : null;
            await advanceDripEnrollment(enrollment.id, enrollment.current_step + 1, nextSendAt);
            await insertAutoReplyLog({ platform: "whatsapp", contact_identifier: enrollment.chat_id, reply_type: "drip", trigger_text: null, reply_text: step.message });
            log.info(`[DripCampaigns] ${enrollment.chat_id}: sent step ${enrollment.current_step + 1}/${config.steps.length}`);
        } catch (e) {
            log.error(`[DripCampaigns] ${enrollment.chat_id}: ${e instanceof Error ? e.message : e}`);
            // try again in an hour, so a number that can't be reached does not hold up the others every minute
            await advanceDripEnrollment(enrollment.id, enrollment.current_step, new Date(now.getTime() + 3_600_000).toISOString());
        }
    }
};
