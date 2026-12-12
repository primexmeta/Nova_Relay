// Mirror of apps/worker/src/automations/giveaway/config.ts + worker responses.

export type AckMode = "react" | "reply" | "none"

export type Giveaway = {
    id: string
    name: string
    enabled: boolean
    prize: string
    groups: Array<{ id: string; name: string }>
    keyword: string
    start_at: string
    end_at: string
    winners_count: number
    min_invites: number
    /** must react to the giveaway start message (any emoji, or exactly reaction_emoji) */
    require_reaction: boolean
    reaction_emoji: string
    ack: AckMode
    messages: {
        start: { enabled: boolean; text: string }
        entry_reply: string
        not_eligible: string
        not_reacted: string
        winners: string
        no_entries: string
        winner_dm: { enabled: boolean; text: string }
    }
}

export type GiveawayConfig = { timezone: string; items: Giveaway[] }

export const MAX_GIVEAWAYS = 30
export const MAX_WINNERS = 20

export const DEFAULT_GIVEAWAY_MESSAGES: Giveaway["messages"] = {
    start: {
        enabled: true,
        text: "🎁 *GIVEAWAY TIME!*\n\nPrize: *{{prize}}*\nSend *{{keyword}}* in this group to enter.\n🏆 {{winners_count}} winner(s) · ends {{end}}\n\nGood luck! 🍀",
    },
    entry_reply: "✅ {{name}}, you're in! ({{entries}} entries so far)",
    not_eligible: "{{mention}} you need at least {{min_invites}} invites in this group to enter. You have {{invites}}.",
    not_reacted: "{{mention}} react to the giveaway message first {{emoji}}, then send {{keyword}} again.",
    winners: "🎉 *Giveaway over!*\n\nPrize: *{{prize}}*\nWinner(s): {{winners}}\n\nCongratulations! 🥳 Thanks to all {{entries}} participants.",
    no_entries: "The giveaway for *{{prize}}* ended with no entries 😕",
    winner_dm: { enabled: true, text: "🎉 Congratulations! You won *{{prize}}* in {{group}}. We'll contact you soon with the details." },
}

export function withGiveawayDefaults(raw: unknown): GiveawayConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<GiveawayConfig>
    // fields added after the first release get defaults so old rows still render
    const items = (Array.isArray(r.items) ? r.items : []).map(g => ({
        ...g,
        require_reaction: !!g.require_reaction,
        reaction_emoji: g.reaction_emoji ?? "",
        messages: { ...DEFAULT_GIVEAWAY_MESSAGES, ...(g.messages ?? {}) },
    }))
    return { timezone: r.timezone || "Asia/Kolkata", items }
}

const localInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function newGiveaway(): Giveaway {
    const start = new Date(Date.now() + 3_600_000)
    start.setMinutes(0, 0, 0)
    return {
        id: Math.random().toString(36).slice(2, 10),
        name: "",
        enabled: true,
        prize: "",
        groups: [],
        keyword: "#join",
        start_at: localInput(start),
        end_at: localInput(new Date(start.getTime() + 2 * 86_400_000)),
        winners_count: 1,
        min_invites: 0,
        require_reaction: false,
        reaction_emoji: "",
        ack: "react",
        messages: structuredClone(DEFAULT_GIVEAWAY_MESSAGES),
    }
}

export type GiveawayStatus = "draft" | "scheduled" | "running" | "drawing" | "ended"

export type GiveawayPreview = {
    id: string
    status: GiveawayStatus
    starts_at: string | null
    ends_at: string | null
    entries: Array<{ id: string; name?: string; at: number; reacted?: boolean; invites?: number; eligible?: boolean }>
    winners: Array<{ id: string; name?: string }>
    messages: { start: string; winners: string; winner_dm: string }
    /** members who reacted to the start message but have not sent the keyword yet */
    reacted_only?: number
}
