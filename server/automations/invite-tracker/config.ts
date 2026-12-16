// Config contract for the "Invite Tracker" card (automations.key = 'invite_tracker').
// apps/web keeps a matching type in apps/web/lib/automations/invite-tracker.ts.

import { WEEKDAYS, isValidTimeZone, type Weekday } from "../lib/time";

export interface InviteTrackerConfig {
    /** groups to track; empty = every group the number is in */
    groups: Array<{ id: string; name: string }>;
    /** count members added by this WhatsApp number itself */
    count_bot_adds: boolean;
    /** take the point back when an invited member leaves or is removed */
    subtract_on_leave: boolean;
    leaderboard_command: string;
    my_invites_command: string;
    top_n: number;
    leaderboard_title: string;
    thank_inviter: { enabled: boolean; message: string };
    milestones: { enabled: boolean; counts: number[]; message: string };
    auto_post: { enabled: boolean; day: Weekday; time: string; timezone: string };
}

export const DEFAULT_INVITE_CONFIG: InviteTrackerConfig = {
    groups: [],
    count_bot_adds: false,
    subtract_on_leave: true,
    leaderboard_command: "!invites",
    my_invites_command: "!myinvites",
    top_n: 10,
    leaderboard_title: "🏆 Top inviters — {{group}}",
    thank_inviter: { enabled: false, message: "🙌 Thanks {{inviter}} for adding {{added}} member(s)! Your total: {{total}}" },
    milestones: { enabled: true, counts: [5, 10, 25, 50, 100], message: "🎉 {{inviter}} has invited {{total}} members to {{group}}! 👏" },
    auto_post: { enabled: false, day: "sun", time: "20:00", timezone: "Asia/Kolkata" },
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const cmd = (v: unknown, d: string) => str(v, d).trim().toLowerCase().slice(0, 40) || d;

export const normalizeInviteConfig = (raw: unknown): InviteTrackerConfig => {
    const r = obj(raw);
    const d = DEFAULT_INVITE_CONFIG;
    const thank = obj(r.thank_inviter);
    const ms = obj(r.milestones);
    const ap = obj(r.auto_post);
    const counts = Array.isArray(ms.counts)
        ? Array.from(new Set(ms.counts.filter((n): n is number => typeof n === "number" && n > 0).map(Math.round))).sort((a, b) => a - b)
        : d.milestones.counts;
    return {
        groups: Array.isArray(r.groups)
            ? r.groups.map(obj).filter((g) => str(g.id, "").endsWith("@g.us")).map((g) => ({ id: str(g.id, ""), name: str(g.name, "") }))
            : d.groups,
        count_bot_adds: bool(r.count_bot_adds, d.count_bot_adds),
        subtract_on_leave: bool(r.subtract_on_leave, d.subtract_on_leave),
        leaderboard_command: cmd(r.leaderboard_command, d.leaderboard_command),
        my_invites_command: cmd(r.my_invites_command, d.my_invites_command),
        top_n: typeof r.top_n === "number" ? Math.min(50, Math.max(1, Math.round(r.top_n))) : d.top_n,
        leaderboard_title: str(r.leaderboard_title, d.leaderboard_title),
        thank_inviter: { enabled: bool(thank.enabled, d.thank_inviter.enabled), message: str(thank.message, d.thank_inviter.message) },
        milestones: { enabled: bool(ms.enabled, d.milestones.enabled), counts, message: str(ms.message, d.milestones.message) },
        auto_post: {
            enabled: bool(ap.enabled, d.auto_post.enabled),
            day: WEEKDAYS.includes(ap.day as Weekday) ? (ap.day as Weekday) : d.auto_post.day,
            time: /^\d{1,2}:\d{2}$/.test(str(ap.time, "")) ? str(ap.time, "") : d.auto_post.time,
            timezone: isValidTimeZone(str(ap.timezone, "")) ? str(ap.timezone, "") : d.auto_post.timezone,
        },
    };
};
