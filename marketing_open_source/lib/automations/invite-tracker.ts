// Mirror of apps/worker/src/automations/invite-tracker/config.ts + worker responses.

export type Weekday = "sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat"

export type InviteTrackerConfig = {
    groups: Array<{ id: string; name: string }>
    count_bot_adds: boolean
    subtract_on_leave: boolean
    leaderboard_command: string
    my_invites_command: string
    top_n: number
    leaderboard_title: string
    thank_inviter: { enabled: boolean; message: string }
    milestones: { enabled: boolean; counts: number[]; message: string }
    auto_post: { enabled: boolean; day: Weekday; time: string; timezone: string }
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
}

export function withInviteDefaults(raw: unknown): InviteTrackerConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<InviteTrackerConfig>
    return {
        ...DEFAULT_INVITE_CONFIG,
        ...r,
        thank_inviter: { ...DEFAULT_INVITE_CONFIG.thank_inviter, ...(r.thank_inviter ?? {}) },
        milestones: { ...DEFAULT_INVITE_CONFIG.milestones, ...(r.milestones ?? {}) },
        auto_post: { ...DEFAULT_INVITE_CONFIG.auto_post, ...(r.auto_post ?? {}) },
    }
}

export type GroupLeaderboard = {
    group_id: string
    group_name: string
    total: number
    rows: Array<{ id: string; name?: string; count: number }>
}

export type InvitePreview = {
    leaderboard: string
    my_invites: string
    thank: string | null
    milestone: string | null
}
