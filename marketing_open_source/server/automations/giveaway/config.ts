// Config contract for the "Giveaway automation" card (automations.key = 'giveaway').
// apps/web keeps a matching type in apps/web/lib/automations/giveaway.ts.

import { isValidTimeZone } from "../lib/time";

export type AckMode = "react" | "reply" | "none";

export interface Giveaway {
    id: string;
    name: string;
    enabled: boolean;
    prize: string;
    groups: Array<{ id: string; name: string }>;
    /** message members send to enter, e.g. "#join" */
    keyword: string;
    /** local "YYYY-MM-DDTHH:MM" in the config timezone */
    start_at: string;
    end_at: string;
    winners_count: number;
    /** 0 = no requirement; otherwise needs this many Invite Tracker invites in that group */
    min_invites: number;
    /** entrants must have reacted to the giveaway start message (checked on entry and again at the draw) */
    require_reaction: boolean;
    /** "" = any emoji counts; otherwise exactly this one */
    reaction_emoji: string;
    ack: AckMode;
    messages: {
        start: { enabled: boolean; text: string };
        entry_reply: string;
        not_eligible: string;
        /** sent when require_reaction is on and the member sent the keyword without reacting */
        not_reacted: string;
        winners: string;
        no_entries: string;
        winner_dm: { enabled: boolean; text: string };
    };
}

export interface GiveawayConfig {
    timezone: string;
    items: Giveaway[];
}

export const MAX_GIVEAWAYS = 30;
export const MAX_WINNERS = 20;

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
};

export const DEFAULT_GIVEAWAY_CONFIG: GiveawayConfig = { timezone: "Asia/Kolkata", items: [] };

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const LOCAL_DT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export const normalizeGiveawayConfig = (raw: unknown): GiveawayConfig => {
    const r = obj(raw);
    const seen = new Set<string>();
    const items = (Array.isArray(r.items) ? r.items : []).slice(0, MAX_GIVEAWAYS).map((raw, i): Giveaway => {
        const g = obj(raw);
        const m = obj(g.messages);
        const d = DEFAULT_GIVEAWAY_MESSAGES;
        let id = str(g.id).trim() || `giveaway${i + 1}`;
        while (seen.has(id)) id += "_";
        seen.add(id);
        return {
            id,
            name: str(g.name).trim() || `Giveaway ${i + 1}`,
            enabled: bool(g.enabled, true),
            prize: str(g.prize).trim(),
            groups: Array.isArray(g.groups)
                ? g.groups.map(obj).filter((x) => str(x.id).endsWith("@g.us")).map((x) => ({ id: str(x.id), name: str(x.name) }))
                : [],
            keyword: str(g.keyword).trim().toLowerCase() || "#join",
            start_at: LOCAL_DT.test(str(g.start_at)) ? str(g.start_at) : "",
            end_at: LOCAL_DT.test(str(g.end_at)) ? str(g.end_at) : "",
            winners_count: typeof g.winners_count === "number" ? Math.min(MAX_WINNERS, Math.max(1, Math.round(g.winners_count))) : 1,
            min_invites: typeof g.min_invites === "number" ? Math.max(0, Math.round(g.min_invites)) : 0,
            require_reaction: bool(g.require_reaction, false),
            reaction_emoji: str(g.reaction_emoji).trim().slice(0, 16),
            ack: (["react", "reply", "none"] as const).includes(g.ack as AckMode) ? (g.ack as AckMode) : "react",
            messages: {
                start: { enabled: bool(obj(m.start).enabled, d.start.enabled), text: str(obj(m.start).text, d.start.text) },
                entry_reply: str(m.entry_reply, d.entry_reply),
                not_eligible: str(m.not_eligible, d.not_eligible),
                not_reacted: str(m.not_reacted, d.not_reacted),
                winners: str(m.winners, d.winners),
                no_entries: str(m.no_entries, d.no_entries),
                winner_dm: { enabled: bool(obj(m.winner_dm).enabled, d.winner_dm.enabled), text: str(obj(m.winner_dm).text, d.winner_dm.text) },
            },
        };
    });
    return { timezone: isValidTimeZone(str(r.timezone)) ? str(r.timezone) : DEFAULT_GIVEAWAY_CONFIG.timezone, items };
};
