// Pure Invite Tracker logic — no WhatsApp or DB access.

import { parseClock, CATCH_UP_MINUTES, type ZonedNow } from "../lib/time";
import type { InviteTrackerConfig } from "./config";

export interface InviterRow {
    id: string;
    name?: string;
    count: number;
}

export const phoneOf = (id: string) => id.split("@")[0] ?? id;
export const mentionOf = (id: string) => `@${phoneOf(id)}`;

export const render = (template: string, vars: Record<string, string | number>): string =>
    template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

export const appliesTo = (cfg: InviteTrackerConfig, chatId: string) =>
    cfg.groups.length === 0 || cfg.groups.some((g) => g.id === chatId);

/** Who gets credit for a join: only "added by someone else", never link joins. */
export const creditedMembers = (
    type: string,
    inviterId: string | null | undefined,
    memberIds: string[],
    botId: string | null,
    countBotAdds: boolean
): string[] => {
    if (type !== "add" || !inviterId) return [];
    if (!countBotAdds && botId && inviterId === botId) return [];
    return Array.from(new Set(memberIds.filter((m) => m && m !== inviterId)));
};

/** Milestone crossed when going from `before` to `after` (highest one wins). */
export const crossedMilestone = (milestones: number[], before: number, after: number): number | null => {
    const hit = milestones.filter((m) => before < m && after >= m);
    return hit.length ? Math.max(...hit) : null;
};

const MEDALS = ["🥇", "🥈", "🥉"];

export const leaderboardText = (cfg: InviteTrackerConfig, groupName: string, rows: InviterRow[]): { text: string; mentions: string[] } => {
    const top = rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count).slice(0, cfg.top_n);
    const title = render(cfg.leaderboard_title, { group: groupName });
    if (!top.length) return { text: `${title}\n\nNo invites yet — add your friends to get on the board! 🚀`, mentions: [] };
    const lines = top.map((r, i) => `${MEDALS[i] ?? `${i + 1}.`} ${mentionOf(r.id)}${r.name ? ` (${r.name})` : ""} — *${r.count}*`);
    return { text: `${title}\n\n${lines.join("\n")}`, mentions: top.map((r) => r.id) };
};

export const myInvitesText = (rows: InviterRow[], memberId: string): string => {
    const sorted = rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
    const idx = sorted.findIndex((r) => r.id === memberId);
    if (idx < 0) return `${mentionOf(memberId)} you haven't added anyone yet. Add friends to climb the board! 🚀`;
    return `${mentionOf(memberId)} you've added *${sorted[idx]!.count}* member(s) — rank #${idx + 1} of ${sorted.length}. 🙌`;
};

/** Weekly auto-post slot: right weekday, at/after the time (within the catch-up window), once per date. */
export const isAutoPostDue = (cfg: InviteTrackerConfig, z: ZonedNow, lastDate: string | undefined): boolean => {
    if (!cfg.auto_post.enabled || z.weekday !== cfg.auto_post.day || lastDate === z.date) return false;
    const t = parseClock(cfg.auto_post.time);
    return t !== null && z.minutes >= t && z.minutes - t <= CATCH_UP_MINUTES;
};

export const matchesCommand = (body: string, command: string) => {
    const b = body.trim().toLowerCase();
    return !!command && (b === command || b.startsWith(command + " "));
};
