import type { Client } from "whatsapp-web.js";
import { getWhatsAppClient, log, sendMessageWithRetry as sendRaw } from "../../config";
import { insertAutoReplyLog } from "../../data/src/automation/autoReplyLog";

/** Sends and records the message in the automation log. */
const sendMessageWithRetry: typeof sendRaw = async (client, chatId, text, opts) => {
    const sent = await sendRaw(client, chatId, text, opts);
    void insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "giveaway", reply_text: typeof text === "string" ? text : null });
    return sent;
};
import { idFormsOf } from "../automod/ids";
import { isOptedOut } from "../../data/src/optOuts/optOuts";
import { deleteAutomationState, getAutomation, getAutomationState, listAutomationState, setAutomationState } from "../store";
import { mentionOf, type GroupMessageEvent } from "../group-event";
import { INVITE_TRACKER_KEY } from "../invite-tracker";
import { normalizeGiveawayConfig, type Giveaway, type GiveawayConfig } from "./config";
import {
    eligibleEntrants, formatLocal, isEntryMessage, isStartMessage, pickWinners, reactionCounts, render, statusOf, windowOf,
    type EligibilityFacts, type GiveawayRun, type GiveawayStatus,
} from "./draw";

export * from "./config";
export * from "./draw";

export const GIVEAWAY_KEY = "giveaway";

// state keys: entry:<giveaway>|<participant>  react:<giveaway>|<participant>  run:<giveaway>
const entryKey = (gid: string, who = "") => `entry:${gid}|${who}`;
const reactKey = (gid: string, who = "") => `react:${gid}|${who}`;
const runKey = (gid: string) => `run:${gid}`;

interface Entry { name?: string; chat_id: string; at: number }
interface ReactionMark { emoji: string; chat_id: string; at: number }

export const loadGiveaways = async (): Promise<{ enabled: boolean; config: GiveawayConfig }> => {
    const row = await getAutomation(GIVEAWAY_KEY);
    return { enabled: !!row?.enabled, config: normalizeGiveawayConfig(row?.config) };
};

const getRun = (gid: string) => getAutomationState<GiveawayRun>(GIVEAWAY_KEY, runKey(gid));

const listEntries = async (gid: string) =>
    (await listAutomationState<Entry>(GIVEAWAY_KEY, entryKey(gid))).map((r) => ({ id: r.state_key.slice(entryKey(gid).length), ...r.data }));

const listReacted = async (gid: string) =>
    new Set((await listAutomationState<ReactionMark>(GIVEAWAY_KEY, reactKey(gid))).map((r) => r.state_key.slice(reactKey(gid).length)));

/** A member's id in every form WhatsApp knows (phone and "@lid"); just the id when offline. */
const formsOf = async (id: string): Promise<string[]> => {
    const client = getWhatsAppClient();
    return client ? idFormsOf(client, id) : [id];
};

/** Invite Tracker count, whichever id form the invite was credited to. */
const inviteCount = async (chatId: string, memberId: string) => {
    let best = 0;
    for (const id of await formsOf(memberId)) {
        best = Math.max(best, (await getAutomationState<{ count: number }>(INVITE_TRACKER_KEY, `count:${chatId}|${id}`))?.count ?? 0);
    }
    return best;
};

/** What each entrant looks like right now — used by the draw and the dashboard. */
const factsFor = async (g: Giveaway, entries: Array<{ id: string; chat_id: string }>): Promise<EligibilityFacts> => {
    const invites = new Map<string, number>();
    if (g.min_invites > 0) for (const e of entries) invites.set(e.id, await inviteCount(e.chat_id, e.id));
    return { invites, reacted: g.require_reaction ? await listReacted(g.id) : new Set() };
};

const varsFor = (g: Giveaway, cfg: GiveawayConfig, extra: Record<string, string | number> = {}) => {
    const w = windowOf(g, cfg.timezone);
    return {
        prize: g.prize,
        keyword: g.keyword,
        winners_count: g.winners_count,
        min_invites: g.min_invites,
        emoji: g.reaction_emoji,
        end: w ? formatLocal(w.end, cfg.timezone) : "",
        start: w ? formatLocal(w.start, cfg.timezone) : "",
        ...extra,
    };
};

/** Sends to every group of the giveaway; returns the sent message id per group. */
const postToGroups = async (client: Client, g: Giveaway, text: string, mentions?: string[]): Promise<Record<string, string>> => {
    const ids: Record<string, string> = {};
    for (const grp of g.groups) {
        try {
            const sent = await sendMessageWithRetry(client, grp.id, text, mentions?.length ? { mentions } : undefined);
            const id = sent?.id?._serialized;
            if (id) ids[grp.id] = id;
        } catch (e) {
            log.error(`[Giveaway] post to ${grp.id}: ${e instanceof Error ? e.message : e}`);
        }
    }
    return ids;
};

/** Group message: "#join" during a running giveaway in that group. Returns true when it was an entry attempt. */
export const handleGiveawayMessage = async (client: Client, ev: GroupMessageEvent): Promise<boolean> => {
    const { enabled, config } = await loadGiveaways();
    if (!enabled) return false;
    const now = new Date();

    for (const g of config.items) {
        if (!g.enabled || !g.groups.some((x) => x.id === ev.chatId) || !isEntryMessage(ev.body, g.keyword)) continue;
        if (statusOf(g, config.timezone, now, await getRun(g.id)) !== "running") continue;

        if (await getAutomationState(GIVEAWAY_KEY, entryKey(g.id, ev.senderId))) return true; // already entered

        const reject = (text: string) =>
            sendMessageWithRetry(client, ev.chatId, text, { mentions: [ev.senderId], quotedMessageId: ev.msg.id._serialized });

        if (g.require_reaction && !(await getAutomationState(GIVEAWAY_KEY, reactKey(g.id, ev.senderId)))) {
            await reject(render(g.messages.not_reacted, varsFor(g, config, { mention: mentionOf(ev.senderId), name: ev.senderName ?? "" })));
            return true;
        }

        if (g.min_invites > 0) {
            const have = await inviteCount(ev.chatId, ev.senderId);
            if (have < g.min_invites) {
                await reject(render(g.messages.not_eligible, varsFor(g, config, { mention: mentionOf(ev.senderId), name: ev.senderName ?? "", invites: have })));
                return true;
            }
        }

        await setAutomationState(GIVEAWAY_KEY, entryKey(g.id, ev.senderId), { name: ev.senderName, chat_id: ev.chatId, at: Date.now() } satisfies Entry);
        log.info(`[Giveaway] ${ev.senderId} entered "${g.name}"`);
        if (g.ack === "react") {
            await ev.msg.react("✅").catch(() => {});
        } else if (g.ack === "reply") {
            const entries = (await listEntries(g.id)).length;
            await sendMessageWithRetry(client, ev.chatId,
                render(g.messages.entry_reply, varsFor(g, config, { name: ev.senderName || mentionOf(ev.senderId), entries })),
                { quotedMessageId: ev.msg.id._serialized });
        }
        return true;
    }
    return false;
};

export interface ReactionEvent {
    chatId: string;
    /** the message that was reacted to */
    messageId: string;
    senderId: string;
    /** "" when the reaction was removed */
    emoji: string;
}

/**
 * A reaction in a group. If it is on the start message of a running giveaway that
 * requires one, the member is marked as reacted (or unmarked when they remove it).
 */
export const handleGiveawayReaction = async (ev: ReactionEvent): Promise<boolean> => {
    const { enabled, config } = await loadGiveaways();
    if (!enabled) return false;
    const now = new Date();
    for (const g of config.items) {
        if (!g.enabled || !g.require_reaction || !g.groups.some((x) => x.id === ev.chatId)) continue;
        const run = await getRun(g.id);
        if (!isStartMessage(run, ev.messageId)) continue;
        if (statusOf(g, config.timezone, now, run) !== "running") return true;
        if (reactionCounts(g, run, ev.messageId, ev.emoji)) {
            // marked under every id form: the "#join" message may come from the other one
            for (const id of await formsOf(ev.senderId)) {
                await setAutomationState(GIVEAWAY_KEY, reactKey(g.id, id), { emoji: ev.emoji, chat_id: ev.chatId, at: Date.now() } satisfies ReactionMark);
            }
            log.info(`[Giveaway] ${ev.senderId} reacted ${ev.emoji} on "${g.name}"`);
        } else {
            // removed, or changed to an emoji that doesn't count
            for (const id of await formsOf(ev.senderId)) await deleteAutomationState(GIVEAWAY_KEY, reactKey(g.id, id));
            log.info(`[Giveaway] ${ev.senderId} un-reacted on "${g.name}"`);
        }
        return true;
    }
    return false;
};

/** Draws winners from the entrants who still qualify, announces them in every giveaway group and DMs them. */
const draw = async (client: Client, cfg: GiveawayConfig, g: Giveaway, run: GiveawayRun | null): Promise<GiveawayRun> => {
    const entries = await listEntries(g.id);
    const eligible = eligibleEntrants(g, entries.map((e) => e.id), await factsFor(g, entries));
    const ids = pickWinners(eligible, g.winners_count);
    const winners = ids.map((id) => ({ id, name: entries.find((e) => e.id === id)?.name }));
    const done: GiveawayRun = { ...run, drawn_at: Date.now(), winners };
    await setAutomationState(GIVEAWAY_KEY, runKey(g.id), done);

    if (!winners.length) {
        await postToGroups(client, g, render(g.messages.no_entries, varsFor(g, cfg)));
        return done;
    }
    await postToGroups(client, g, render(g.messages.winners, varsFor(g, cfg, {
        winners: winners.map((w) => mentionOf(w.id)).join(", "),
        entries: eligible.length,
    })), ids);
    if (g.messages.winner_dm.enabled) {
        for (const w of winners) {
            if (await isOptedOut(w.id)) continue;
            const groupName = g.groups.find((x) => x.id === entries.find((e) => e.id === w.id)?.chat_id)?.name || "the group";
            await sendMessageWithRetry(client, w.id, render(g.messages.winner_dm.text, varsFor(g, cfg, { group: groupName, name: w.name ?? "" })))
                .catch((e) => log.error(`[Giveaway] DM ${w.id}: ${e instanceof Error ? e.message : e}`));
        }
    }
    log.info(`[Giveaway] "${g.name}" drawn — ${winners.length} winner(s) from ${eligible.length} eligible of ${entries.length} entries`);
    return done;
};

/** Every minute: post start announcements and draw finished giveaways. */
export const tickGiveaways = async (client: Client, now: Date): Promise<void> => {
    const { enabled, config } = await loadGiveaways();
    if (!enabled) return;
    for (const g of config.items) {
        if (!g.enabled) continue;
        const run = await getRun(g.id);
        const status = statusOf(g, config.timezone, now, run);
        if (status === "running" && g.messages.start.enabled && !run?.start_announced) {
            await setAutomationState(GIVEAWAY_KEY, runKey(g.id), { ...run, start_announced: true });
            const start_messages = await postToGroups(client, g, render(g.messages.start.text, varsFor(g, config)));
            // remembered so "react to the giveaway message" can be checked
            await setAutomationState(GIVEAWAY_KEY, runKey(g.id), { ...run, start_announced: true, start_messages });
        } else if (status === "drawing") {
            await draw(client, config, g, run);
        }
    }
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface GiveawayPreview {
    id: string;
    status: GiveawayStatus;
    starts_at: string | null;
    ends_at: string | null;
    entries: Array<{ id: string; name?: string; at: number; reacted?: boolean; invites?: number; eligible?: boolean }>;
    winners: Array<{ id: string; name?: string }>;
    messages: { start: string; winners: string; winner_dm: string };
    /** members who reacted to the start message but have not sent the keyword yet */
    reacted_only?: number;
}

export const previewGiveaways = async (rawConfig: unknown): Promise<{ items: GiveawayPreview[] }> => {
    const cfg = normalizeGiveawayConfig(rawConfig);
    const now = new Date();
    return {
        items: await Promise.all(cfg.items.map(async (g): Promise<GiveawayPreview> => {
            const run = await getRun(g.id);
            const w = windowOf(g, cfg.timezone);
            const entries = (await listEntries(g.id)).sort((a, b) => b.at - a.at);
            const facts = await factsFor(g, entries);
            const eligible = new Set(eligibleEntrants(g, entries.map((e) => e.id), facts));
            const entered = new Set(entries.map((e) => e.id));
            return {
                id: g.id,
                status: statusOf(g, cfg.timezone, now, run),
                starts_at: w?.start.toISOString() ?? null,
                ends_at: w?.end.toISOString() ?? null,
                entries: entries.slice(0, 200).map(({ id, name, at }) => ({
                    id, name, at,
                    ...(g.require_reaction ? { reacted: facts.reacted.has(id) } : {}),
                    ...(g.min_invites > 0 ? { invites: facts.invites.get(id) ?? 0 } : {}),
                    eligible: eligible.has(id),
                })),
                winners: run?.winners ?? [],
                messages: {
                    start: render(g.messages.start.text, varsFor(g, cfg)),
                    winners: render(g.messages.winners, varsFor(g, cfg, {
                        winners: Array.from({ length: Math.min(g.winners_count, 3) }, (_, i) => `@91980000000${i + 1}`).join(", "),
                        entries: 42,
                    })),
                    winner_dm: render(g.messages.winner_dm.text, varsFor(g, cfg, { group: g.groups[0]?.name || "Sample Group", name: "Rahul" })),
                },
                ...(g.require_reaction ? { reacted_only: [...facts.reacted].filter((id) => !entered.has(id)).length } : {}),
            };
        })),
    };
};

/** "End now": draw immediately, whatever the end time. */
export const endGiveawayNow = async (client: Client, rawConfig: unknown, id: string) => {
    const cfg = normalizeGiveawayConfig(rawConfig);
    const g = cfg.items.find((x) => x.id === id);
    if (!g) throw new Error("Giveaway not found");
    const run = await getRun(g.id);
    if (run?.drawn_at) throw new Error("This giveaway is already drawn — use Reroll to pick another winner");
    return draw(client, cfg, g, run);
};

/** Picks one extra winner (e.g. a winner didn't respond) and announces it. */
export const rerollGiveaway = async (client: Client, rawConfig: unknown, id: string) => {
    const cfg = normalizeGiveawayConfig(rawConfig);
    const g = cfg.items.find((x) => x.id === id);
    if (!g) throw new Error("Giveaway not found");
    const run = await getRun(g.id);
    if (!run?.drawn_at) throw new Error("Draw the giveaway first");
    const entries = await listEntries(g.id);
    const eligible = eligibleEntrants(g, entries.map((e) => e.id), await factsFor(g, entries));
    const [pick] = pickWinners(eligible, 1, (run.winners ?? []).map((w) => w.id));
    if (!pick) throw new Error("No other eligible entries left to pick from");
    const winner = { id: pick, name: entries.find((e) => e.id === pick)?.name };
    await setAutomationState(GIVEAWAY_KEY, runKey(g.id), { ...run, winners: [...(run.winners ?? []), winner] });
    await postToGroups(client, g, `🔁 *New winner* for *${g.prize}*: ${mentionOf(pick)} 🎉`, [pick]);
    if (g.messages.winner_dm.enabled && !(await isOptedOut(pick))) {
        await sendMessageWithRetry(client, pick, render(g.messages.winner_dm.text, varsFor(g, cfg, { group: g.groups[0]?.name ?? "the group", name: winner.name ?? "" }))).catch(() => {});
    }
    return winner;
};
