import type { Client, GroupNotification } from "whatsapp-web.js";
import { log, sendMessageWithRetry as sendRaw } from "../../config";
import { insertAutoReplyLog } from "../../data/src/automation/autoReplyLog";

/** Sends and records the message in the automation log. */
const sendMessageWithRetry: typeof sendRaw = async (client, chatId, text, opts) => {
    const sent = await sendRaw(client, chatId, text, opts);
    void insertAutoReplyLog({ platform: "whatsapp", contact_identifier: chatId, reply_type: "invite_tracker", reply_text: typeof text === "string" ? text : null });
    return sent;
};
import { deleteAutomationState, getAutomation, getAutomationState, listAutomationState, setAutomationState } from "../store";
import { zonedNow } from "../lib/time";
import { botIdForms } from "../automod/ids";
import { normalizeInviteConfig, type InviteTrackerConfig } from "./config";
import {
    appliesTo, creditedMembers, crossedMilestone, isAutoPostDue, leaderboardText, matchesCommand,
    mentionOf, myInvitesText, render, type InviterRow,
} from "./tracker";

export * from "./config";
export * from "./tracker";

export const INVITE_TRACKER_KEY = "invite_tracker";

// state keys: count:<group>|<inviter>  member:<group>|<member>  autopost:<group>
const countKey = (g: string, inviter = "") => `count:${g}|${inviter}`;
const memberKey = (g: string, member: string) => `member:${g}|${member}`;

interface CountData { count: number; name?: string }

export const loadInviteTracker = async (): Promise<{ enabled: boolean; config: InviteTrackerConfig }> => {
    const row = await getAutomation(INVITE_TRACKER_KEY);
    return { enabled: !!row?.enabled, config: normalizeInviteConfig(row?.config) };
};

const groupName = async (client: Client, chatId: string) => {
    try {
        return (await client.getChatById(chatId)).name || "this group";
    } catch {
        return "this group";
    }
};

const contactName = async (client: Client, id: string) => {
    try {
        const c = await client.getContactById(id);
        return c.pushname || c.name || undefined;
    } catch {
        return undefined;
    }
};

export const getGroupRows = async (chatId: string): Promise<InviterRow[]> =>
    (await listAutomationState<CountData>(INVITE_TRACKER_KEY, countKey(chatId))).map((r) => ({
        id: r.state_key.slice(countKey(chatId).length),
        name: r.data.name,
        count: r.data.count ?? 0,
    }));

const postLeaderboard = async (client: Client, cfg: InviteTrackerConfig, chatId: string) => {
    const { text, mentions } = leaderboardText(cfg, await groupName(client, chatId), await getGroupRows(chatId));
    await sendMessageWithRetry(client, chatId, text, { mentions });
};

export const handleInviteJoin = async (client: Client, n: GroupNotification): Promise<void> => {
    const { enabled, config } = await loadInviteTracker();
    if (!enabled || !appliesTo(config, n.chatId)) return;

    // the linked number may appear as its phone id or its "@lid" id
    const bot = await botIdForms(client);
    const botId = n.author && bot.includes(n.author) ? n.author : (client.info?.wid?._serialized ?? null);
    const members = creditedMembers(n.type, n.author, (n.recipientIds ?? []).filter((m) => !bot.includes(m)), botId, config.count_bot_adds);
    if (!members.length) return;
    const inviter = n.author;

    // a member who left and was added again is only counted once
    let added = 0;
    for (const m of members) {
        if (await getAutomationState(INVITE_TRACKER_KEY, memberKey(n.chatId, m))) continue;
        await setAutomationState(INVITE_TRACKER_KEY, memberKey(n.chatId, m), { inviter, at: Date.now() });
        added++;
    }
    if (!added) return;

    const prev = (await getAutomationState<CountData>(INVITE_TRACKER_KEY, countKey(n.chatId, inviter))) ?? { count: 0 };
    const name = (await contactName(client, inviter)) ?? prev.name;
    const total = prev.count + added;
    await setAutomationState(INVITE_TRACKER_KEY, countKey(n.chatId, inviter), { count: total, name } satisfies CountData);
    log.info(`[Invites] ${inviter} +${added} in ${n.chatId} (total ${total})`);

    const vars = { inviter: mentionOf(inviter), added, total, group: await groupName(client, n.chatId) };
    if (config.thank_inviter.enabled) {
        await sendMessageWithRetry(client, n.chatId, render(config.thank_inviter.message, vars), { mentions: [inviter] });
    }
    const milestone = config.milestones.enabled ? crossedMilestone(config.milestones.counts, prev.count, total) : null;
    if (milestone) {
        await sendMessageWithRetry(client, n.chatId, render(config.milestones.message, { ...vars, total: milestone }), { mentions: [inviter] });
    }
};

export const handleInviteLeave = async (n: GroupNotification): Promise<void> => {
    const { enabled, config } = await loadInviteTracker();
    if (!enabled || !config.subtract_on_leave || !appliesTo(config, n.chatId)) return;
    for (const m of n.recipientIds ?? []) {
        const rec = await getAutomationState<{ inviter?: string }>(INVITE_TRACKER_KEY, memberKey(n.chatId, m));
        if (!rec?.inviter) continue;
        const key = countKey(n.chatId, rec.inviter);
        const prev = await getAutomationState<CountData>(INVITE_TRACKER_KEY, key);
        if (prev) await setAutomationState(INVITE_TRACKER_KEY, key, { ...prev, count: Math.max(0, prev.count - 1) });
        await deleteAutomationState(INVITE_TRACKER_KEY, memberKey(n.chatId, m));
    }
};

/** "!invites" / "!myinvites" in a group. Returns true when it replied. */
export const handleInviteCommand = async (client: Client, chatId: string, senderId: string, body: string): Promise<boolean> => {
    const { enabled, config } = await loadInviteTracker();
    if (!enabled || !appliesTo(config, chatId)) return false;
    if (matchesCommand(body, config.my_invites_command)) {
        await sendMessageWithRetry(client, chatId, myInvitesText(await getGroupRows(chatId), senderId), { mentions: [senderId] });
        return true;
    }
    if (matchesCommand(body, config.leaderboard_command)) {
        await postLeaderboard(client, config, chatId);
        return true;
    }
    return false;
};

/** Groups to auto-post in: the configured ones, or every group that has counts. */
const trackedGroups = async (cfg: InviteTrackerConfig): Promise<string[]> => {
    if (cfg.groups.length) return cfg.groups.map((g) => g.id);
    const rows = await listAutomationState(INVITE_TRACKER_KEY, "count:");
    return Array.from(new Set(rows.map((r) => r.state_key.slice("count:".length).split("|")[0]!)));
};

export const tickInviteTracker = async (client: Client, now: Date): Promise<void> => {
    const { enabled, config } = await loadInviteTracker();
    if (!enabled || !config.auto_post.enabled) return;
    const z = zonedNow(now, config.auto_post.timezone);
    for (const chatId of await trackedGroups(config)) {
        const last = await getAutomationState<{ date: string }>(INVITE_TRACKER_KEY, `autopost:${chatId}`);
        if (!isAutoPostDue(config, z, last?.date)) continue;
        await setAutomationState(INVITE_TRACKER_KEY, `autopost:${chatId}`, { date: z.date });
        await postLeaderboard(client, config, chatId).catch((e) => log.error(`[Invites] auto-post ${chatId}: ${e instanceof Error ? e.message : e}`));
    }
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export const getLeaderboards = async (client: Client | null) => {
    const rows = await listAutomationState<CountData>(INVITE_TRACKER_KEY, "count:");
    const byGroup = new Map<string, InviterRow[]>();
    for (const r of rows) {
        const [group, inviter] = r.state_key.slice("count:".length).split("|") as [string, string];
        byGroup.set(group, [...(byGroup.get(group) ?? []), { id: inviter, name: r.data.name, count: r.data.count ?? 0 }]);
    }
    return Promise.all([...byGroup.entries()].map(async ([group_id, list]) => ({
        group_id,
        group_name: client ? await groupName(client, group_id) : group_id,
        total: list.reduce((n, r) => n + r.count, 0),
        rows: list.filter((r) => r.count > 0).sort((a, b) => b.count - a.count),
    })));
};

export const resetGroupInvites = async (chatId: string) => {
    await deleteAutomationState(INVITE_TRACKER_KEY, countKey(chatId));
    await deleteAutomationState(INVITE_TRACKER_KEY, `member:${chatId}|`);
    await deleteAutomationState(INVITE_TRACKER_KEY, `autopost:${chatId}`);
};

/** Messages rendered with sample data, so the dashboard shows exactly what members will see. */
export const previewInviteMessages = (rawConfig: unknown) => {
    const cfg = normalizeInviteConfig(rawConfig);
    const sample: InviterRow[] = [
        { id: "919800000001@c.us", name: "Rahul", count: 12 },
        { id: "919800000002@c.us", name: "Priya", count: 9 },
        { id: "919800000003@c.us", name: "Aman", count: 4 },
    ];
    const vars = { inviter: "@919800000001", added: 2, total: 12, group: "Sample Group" };
    return {
        leaderboard: leaderboardText(cfg, "Sample Group", sample).text,
        my_invites: myInvitesText(sample, "919800000002@c.us"),
        thank: cfg.thank_inviter.enabled ? render(cfg.thank_inviter.message, vars) : null,
        milestone: cfg.milestones.enabled && cfg.milestones.counts.length
            ? render(cfg.milestones.message, { ...vars, total: cfg.milestones.counts[0]! })
            : null,
    };
};
