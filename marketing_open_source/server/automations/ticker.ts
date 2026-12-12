import { getIsClientReady, getWhatsAppClient, log, perWorkspace } from "../config";
import { forEachWorkspace } from "../supabase";
import { sweepMetaState } from "../channels";
import { tickScheduledActions } from "./scheduled-actions";
import { tickInviteTracker } from "./invite-tracker";
import { tickGiveaways } from "./giveaway";
import { tickEngagement } from "./engagement";
import { tickLeadFollowUp } from "./lead-capture";
import { tickFeedbackRequests } from "./feedback-requests";
import { tickDripCampaigns } from "./drip-campaigns";
import { tickReEngagement } from "./re-engagement";
import { tickWeeklyDigest } from "./weekly-digest";

let timer: ReturnType<typeof setTimeout> | null = null;
let busy = false;
// hourly clean-up of Meta state, tracked per workspace
const sweepState = perWorkspace(() => ({ lastSweep: 0 }));

/** One minute of automations for ONE workspace (runs inside that workspace's context). */
const tickWorkspace = async (now: Date) => {
    try {
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        const tasks: Promise<unknown>[] = [
            // picks the web client or the Meta API itself, depending on the card's channel
            tickEngagement(now),
            tickLeadFollowUp(now),
            tickFeedbackRequests(now),
            tickDripCampaigns(now),
            tickReEngagement(now),
            tickWeeklyDigest(now),
        ];
        // group-only automations need the QR-linked number
        if (client) tasks.push(tickScheduledActions(client, now), tickInviteTracker(client, now), tickGiveaways(client, now));
        const sweep = sweepState();
        if (now.getTime() - sweep.lastSweep > 3_600_000) {
            sweep.lastSweep = now.getTime();
            tasks.push(sweepMetaState(now.getTime()));
        }
        const results = await Promise.allSettled(tasks);
        for (const r of results) if (r.status === "rejected") log.error(`[Automations] tick failed: ${r.reason}`);
    } catch (error) {
        log.error(`[Automations] tick failed: ${error instanceof Error ? error.message : String(error)}`);
    }
};

const tick = async () => {
    if (busy) return;
    busy = true;
    const now = new Date();
    try {
        await forEachWorkspace(() => tickWorkspace(now));
    } finally {
        busy = false;
    }
};

/** Runs time-based automations once a minute, aligned to the start of each minute. */
export const startAutomationTicker = () => {
    if (timer) return;
    const schedule = () => {
        timer = setTimeout(() => {
            tick().catch(() => {});
            schedule();
        }, 60_000 - (Date.now() % 60_000) + 1_000);
    };
    schedule();
    log.scheduler("Automation ticker started (scheduled actions, invite leaderboard, giveaways, quiz/poll/challenge, lead follow-up, feedback requests, drip campaigns, re-engagement, weekly digest)");
};
