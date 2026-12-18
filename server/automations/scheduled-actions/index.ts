import type { Client } from "whatsapp-web.js";
import { automatedSend, log, sendMessageWithRetry } from "../../config";
import { insertAutoReplyLog } from "../../data";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { zonedNow } from "../lib/time";
import { normalizeScheduledConfig, type ScheduledActionsConfig, type ScheduledItem } from "./config";
import { isDue, nextRuns, recipientsOf, renderMessage } from "./schedule";

export * from "./config";
export * from "./schedule";

export const SCHEDULED_ACTIONS_KEY = "scheduled_actions";

export interface LastRun {
    /** local date the slot belonged to */
    slot: string;
    at: number;
    sent: number;
    failed: number;
    status: "sending" | "done";
}

const lastKey = (itemId: string) => `last:${itemId}`;
// ids of actions in flight
const running = new Set<string>();
const runKey = (id: string) => id;

export const loadScheduledActions = async (): Promise<{ enabled: boolean; config: ScheduledActionsConfig }> => {
    const row = await getAutomation(SCHEDULED_ACTIONS_KEY);
    return { enabled: !!row?.enabled, config: normalizeScheduledConfig(row?.config) };
};

/** Sends one item to all its recipients, one by one with a gap. */
export const sendItem = async (
    client: Client,
    item: ScheduledItem,
    cfg: ScheduledActionsConfig,
    reason: "schedule" | "manual"
): Promise<{ sent: number; failed: number; errors: string[] }> => {
    const recipients = recipientsOf(item);
    const text = renderMessage(item.message, new Date(), cfg.timezone);
    let sent = 0;
    const errors: string[] = [];
    for (const [i, chatId] of recipients.entries()) {
        if (i > 0) await new Promise((r) => setTimeout(r, cfg.gap_seconds * 1000));
        // groups are exempt; a person who opted out is skipped
        if (await isOptedOut(chatId)) {
            errors.push(`${chatId}: opted out, not sent`);
            continue;
        }
        try {
            await automatedSend(text, () => sendMessageWithRetry(client, chatId, text));
            sent++;
            await insertAutoReplyLog({
                platform: "whatsapp",
                contact_identifier: chatId,
                reply_type: "scheduled",
                trigger_text: `${reason === "manual" ? "Send now" : "Scheduled"}: ${item.name}`,
                reply_text: text,
            });
        } catch (error) {
            errors.push(`${chatId}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
    log.info(`[Scheduled] "${item.name}" (${reason}) → ${sent}/${recipients.length} sent`);
    return { sent, failed: errors.length, errors };
};

/** Called every minute by the automation ticker. */
export const tickScheduledActions = async (client: Client, now: Date): Promise<void> => {
    const { enabled, config } = await loadScheduledActions();
    if (!enabled) return;
    const z = zonedNow(now, config.timezone);

    for (const item of config.items) {
        if (!item.enabled || running.has(runKey(item.id)) || !item.message.trim()) continue;
        const last = await getAutomationState<LastRun>(SCHEDULED_ACTIONS_KEY, lastKey(item.id));
        if (!isDue(item.schedule, z, last?.slot)) continue;

        // claim the slot before sending so a restart mid-send never sends twice
        running.add(runKey(item.id));
        await setAutomationState(SCHEDULED_ACTIONS_KEY, lastKey(item.id), { slot: z.date, at: Date.now(), sent: 0, failed: 0, status: "sending" } satisfies LastRun);
        sendItem(client, item, config, "schedule")
            .then(({ sent, failed }) =>
                setAutomationState(SCHEDULED_ACTIONS_KEY, lastKey(item.id), { slot: z.date, at: Date.now(), sent, failed, status: "done" } satisfies LastRun))
            .catch((error) => log.error(`[Scheduled] "${item.name}" failed: ${error instanceof Error ? error.message : String(error)}`))
            .finally(() => running.delete(runKey(item.id)));
    }
};

// ---------------------------------------------------------------------------
// Dashboard: upcoming runs (no sending) and "Send now".
// ---------------------------------------------------------------------------

export interface ItemPreview {
    id: string;
    recipients: number;
    next_runs: string[];
    rendered: string;
    last_run: LastRun | null;
    warning?: string;
}

export const previewScheduledActions = async (rawConfig: unknown): Promise<{ timezone: string; items: ItemPreview[] }> => {
    const cfg = normalizeScheduledConfig(rawConfig);
    const now = new Date();
    const items = await Promise.all(cfg.items.map(async (item): Promise<ItemPreview> => {
        const last = await getAutomationState<LastRun>(SCHEDULED_ACTIONS_KEY, lastKey(item.id));
        const recipients = recipientsOf(item).length;
        const runs = nextRuns(item.schedule, cfg.timezone, now, 3, last?.slot);
        let warning: string | undefined;
        if (!recipients) warning = "No valid recipients";
        else if (!item.message.trim()) warning = "Message is empty";
        else if (!runs.length) warning = item.schedule.repeat === "once" ? (last ? "Already sent" : "Date/time is in the past") : "No upcoming runs";
        return {
            id: item.id,
            recipients,
            next_runs: runs.map((d) => d.toISOString()),
            rendered: renderMessage(item.message, runs[0] ?? now, cfg.timezone),
            last_run: last,
            warning,
        };
    }));
    return { timezone: cfg.timezone, items };
};

export const sendScheduledItemNow = async (client: Client, rawConfig: unknown, itemId: string) => {
    const cfg = normalizeScheduledConfig(rawConfig);
    const item = cfg.items.find((i) => i.id === itemId);
    if (!item) throw new Error("Scheduled item not found");
    if (!item.message.trim()) throw new Error("Message is empty");
    if (!recipientsOf(item).length) throw new Error("No valid recipients");
    return sendItem(client, item, cfg, "manual");
};
