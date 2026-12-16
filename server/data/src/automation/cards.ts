// The 21 automation cards: read, save and switch on/off.
// Shared by the dashboard (app/wa-automation-actions.ts), /v1/automations and the automation MCP server.
// Only imports lib/*, so Next server actions can import it too.

import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { AUTOMATION_CATALOG, getCatalogItem, type AutomationChannel, type AutomationStatus } from "../../../../lib/automations/catalog";
import { withPromptDefaults, type PromptAutomationConfig } from "../../../../lib/automations/prompt-based";
import { MAX_DEPTH, MAX_LABEL_LENGTH, MAX_QUESTIONS_PER_MENU, withFaqDefaults, type FaqConfig, type FaqNode } from "../../../../lib/automations/faq";
import { withInviteDefaults, type InviteTrackerConfig } from "../../../../lib/automations/invite-tracker";
import { MAX_ITEMS, MAX_RECIPIENTS, withScheduledDefaults, type ScheduledActionsConfig } from "../../../../lib/automations/scheduled-actions";
import { MAX_GIVEAWAYS, MAX_WINNERS, withGiveawayDefaults, type GiveawayConfig } from "../../../../lib/automations/giveaway";
import { MAX_WORDS, withModerationDefaults, type ModerationConfig } from "../../../../lib/automations/moderation";
import { MAX_LIST, withAutomodDefaults, type AutomodConfig } from "../../../../lib/automations/automod";
import { MAX_COMMANDS, MAX_STEPS, RESERVED, slug, withCommandsDefaults, type CommandsConfig } from "../../../../lib/automations/commands";
import { MAX_ACTIVITIES, MAX_OPTIONS, withEngagementDefaults, type EngagementConfig } from "../../../../lib/automations/engagement";
import { withLeadCaptureDefaults, type LeadCaptureConfig } from "../../../../lib/automations/lead-capture";
import { withConversationTagsDefaults, type ConversationTagsConfig } from "../../../../lib/automations/conversation-tags";
import { withBusinessHoursDefaults, type BusinessHoursConfig } from "../../../../lib/automations/business-hours";
import { withBookingRequestsDefaults, type BookingRequestsConfig } from "../../../../lib/automations/booking-requests";
import { withSupportTicketsDefaults, type SupportTicketsConfig } from "../../../../lib/automations/support-tickets";
import { withFeedbackRequestsDefaults, type FeedbackRequestsConfig } from "../../../../lib/automations/feedback-requests";
import { withGroupWelcomeDefaults, type GroupWelcomeConfig } from "../../../../lib/automations/group-welcome";
import { withDripCampaignsDefaults, type DripCampaignsConfig } from "../../../../lib/automations/drip-campaigns";
import { withAutoTranslationDefaults, type AutoTranslationConfig } from "../../../../lib/automations/auto-translation";
import { withReEngagementDefaults, type ReEngagementConfig } from "../../../../lib/automations/re-engagement";
import { withWeeklyDigestDefaults, type WeeklyDigestConfig } from "../../../../lib/automations/weekly-digest";

// Card keys use underscores (prompt_based, command_based). The older preview routes use hyphens
// (/automations/prompt-based/preview, /commands/preview); those are routes, not card keys.
export const CARD_KEYS: readonly string[] = AUTOMATION_CATALOG.map((a) => a.key);
export const isCardKey = (key: unknown): key is string => typeof key === "string" && CARD_KEYS.includes(key);

const unknownCard = (key: string) =>
    errResult("not_found", `No automation card "${key}". Use one of: ${CARD_KEYS.join(", ")}`);

// WhatsApp runs on the QR-linked number only, so every card is on the "web" channel.
const channelOf = (_v: unknown): AutomationChannel => "web";

const cleanList = (v: unknown) =>
    Array.isArray(v) ? Array.from(new Set(v.map((x) => String(x).trim()).filter(Boolean))).slice(0, 200) : [];

const clampInt = (v: unknown, d: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || d)));

// ─── Reading ──────────────────────────────────────────────────────────────────

export type AutomationSummary = { key: string; enabled: boolean; channel: AutomationChannel; updated_at: string | null };
export type AutomationCardSummary = AutomationSummary & { title: string; category: string; status: AutomationStatus };

type Row = { key: string; enabled: boolean; channel: unknown; config?: unknown; updated_at: string | null };

const readRows = async (): Promise<ServiceResult<{ rows: Row[]; conditional: { conditional_enabled?: boolean; updated_at?: string } | null }>> => {
    const db = getDb();
    const [{ data: rows, error: e1 }, { data: settings, error: e2 }] = await Promise.all([
        db.from("automations").select("key, enabled, channel, updated_at"),
        db.from("automation_settings").select("conditional_enabled, updated_at").eq("platform", "whatsapp").maybeSingle(),
    ]);
    if (e1 || e2) return errResult("internal", (e1 ?? e2)!.message);
    return okResult({ rows: (rows ?? []) as Row[], conditional: settings ?? null });
};

/** Saved cards only, as the dashboard grid has always read them. */
export const getAutomationSummaryRows = async (): Promise<ServiceResult<AutomationSummary[]>> => {
    const r = await readRows();
    if (r.error !== undefined) return r;
    const { rows, conditional } = r.data;
    const list = rows.filter((x) => !!getCatalogItem(x.key)).map((x) => ({ key: x.key, enabled: !!x.enabled, channel: channelOf(x.channel), updated_at: x.updated_at }));
    // Conditional flows predate the cards; their switch still lives in automation_settings.
    return okResult(list.map((x) => x.key === "conditions_based"
        ? { ...x, enabled: !!conditional?.conditional_enabled, updated_at: conditional?.updated_at ?? x.updated_at }
        : x));
};

/** All 21 cards, saved or not, in catalog order. */
export const listAutomationCards = async (): Promise<ServiceResult<AutomationCardSummary[]>> => {
    const r = await readRows();
    if (r.error !== undefined) return r;
    const { rows, conditional } = r.data;
    const byKey = new Map(rows.map((x) => [x.key, x]));
    return okResult(AUTOMATION_CATALOG.map((item) => {
        const row = byKey.get(item.key);
        const base = { key: item.key, title: item.title, category: item.category, status: item.status, channel: channelOf(row?.channel) };
        if (item.key === "conditions_based") {
            return { ...base, enabled: !!conditional?.conditional_enabled, updated_at: conditional?.updated_at ?? row?.updated_at ?? null };
        }
        return { ...base, enabled: !!row?.enabled, updated_at: row?.updated_at ?? null };
    }));
};

const DEFAULTS: Record<string, (raw: unknown) => unknown> = {
    prompt_based: withPromptDefaults,
    // a never-saved row has config {}: show the sample questions
    faq: (raw) => withFaqDefaults(raw && typeof raw === "object" && Object.keys(raw).length ? raw : null),
    command_based: withCommandsDefaults,
    automod: withAutomodDefaults,
    hate_speech_prevention: withModerationDefaults,
    auto_translation: withAutoTranslationDefaults,
    group_welcome: withGroupWelcomeDefaults,
    invite_tracker: withInviteDefaults,
    giveaway: withGiveawayDefaults,
    quiz_poll_challenge: withEngagementDefaults,
    lead_capture: withLeadCaptureDefaults,
    conversation_tags: withConversationTagsDefaults,
    business_hours: withBusinessHoursDefaults,
    booking_requests: withBookingRequestsDefaults,
    support_tickets: withSupportTicketsDefaults,
    feedback_requests: withFeedbackRequestsDefaults,
    drip_campaigns: withDripCampaignsDefaults,
    re_engagement: withReEngagementDefaults,
    weekly_digest: withWeeklyDigestDefaults,
    scheduled_actions: withScheduledDefaults,
};

export type AutomationCard<C = unknown> = {
    key: string;
    title: string;
    enabled: boolean;
    channel: AutomationChannel;
    config: C;
    updated_at: string | null;
};

/** The saved row as stored (config not filled with defaults). */
export const readAutomationRow = async (key: string): Promise<ServiceResult<{ enabled: boolean; channel: AutomationChannel; config: unknown; updated_at: string | null }>> => {
    const { data, error } = await getDb().from("automations").select("enabled, channel, config, updated_at").eq("key", key).maybeSingle();
    if (error) return errResult("internal", error.message);
    return okResult({ enabled: !!data?.enabled, channel: channelOf(data?.channel), config: data?.config ?? {}, updated_at: data?.updated_at ?? null });
};

/**
 * One card with its config filled with defaults. "conditions_based" has no config of its own:
 * its switch is automation_settings.conditional_enabled and its content is the flows list.
 */
export const getAutomationCard = async <C = unknown>(key: string): Promise<ServiceResult<AutomationCard<C>>> => {
    const item = getCatalogItem(key);
    if (!item) return unknownCard(key);
    const row = await readAutomationRow(key);
    if (row.error !== undefined) return row;
    if (key === "conditions_based") {
        const db = getDb();
        const [{ data: settings, error: e1 }, { data: flows, error: e2 }] = await Promise.all([
            db.from("automation_settings").select("conditional_enabled, updated_at").eq("platform", "whatsapp").maybeSingle(),
            db.from("conditional_flows").select("*").eq("platform", "whatsapp").order("created_at", { ascending: false }),
        ]);
        if (e1 || e2) return errResult("internal", (e1 ?? e2)!.message);
        return okResult({
            key, title: item.title,
            enabled: !!settings?.conditional_enabled,
            channel: row.data.channel,
            config: { flows: flows ?? [] } as C,
            updated_at: settings?.updated_at ?? row.data.updated_at,
        });
    }
    let config: unknown;
    try {
        config = DEFAULTS[key] ? DEFAULTS[key](row.data.config) : row.data.config;
    } catch {
        config = row.data.config;
    }
    return okResult({ key, title: item.title, enabled: row.data.enabled, channel: row.data.channel, config: config as C, updated_at: row.data.updated_at });
};

// ─── Validation (the same rules the dashboard editors have always used) ──────

type Prepared = { config: unknown; label: string } | { problem: string };

function validateTree(nodes: FaqNode[], depth: number, path: string): string | null {
    if (nodes.length > MAX_QUESTIONS_PER_MENU) return `${path}: max ${MAX_QUESTIONS_PER_MENU} questions per menu`;
    if (depth > MAX_DEPTH) return `${path}: max ${MAX_DEPTH} levels of follow-up questions`;
    const seen = new Set<string>();
    for (const [i, n] of nodes.entries()) {
        const label = `${path} › question ${i + 1}`;
        const q = n.question.trim();
        if (!q) return `${label} is empty`;
        if (q.length > MAX_LABEL_LENGTH) return `${label} is longer than ${MAX_LABEL_LENGTH} characters`;
        if (seen.has(q.toLowerCase())) return `${path} has the question "${q}" twice`;
        seen.add(q.toLowerCase());
        if (!n.answer.trim()) return `Add an answer for "${q}"`;
        const child = validateTree(n.children, depth + 1, `"${q}"`);
        if (child) return child;
    }
    return null;
}

function validateScheduled(c: ScheduledActionsConfig): string | null {
    if (c.items.length > MAX_ITEMS) return `Max ${MAX_ITEMS} scheduled messages`;
    for (const [i, it] of c.items.entries()) {
        const name = it.name.trim() || `Message ${i + 1}`;
        if (!it.message.trim()) return `"${name}": message is empty`;
        const recipients = it.numbers.length + it.groups.length;
        if (!recipients) return `"${name}": add at least one number or group`;
        if (recipients > MAX_RECIPIENTS) return `"${name}": max ${MAX_RECIPIENTS} recipients`;
        if (!/^\d{1,2}:\d{2}$/.test(it.schedule.time)) return `"${name}": pick a time`;
        if (it.schedule.repeat === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(it.schedule.date)) return `"${name}": pick a date`;
        if (it.schedule.repeat === "weekly" && !it.schedule.days.length) return `"${name}": pick at least one weekday`;
    }
    return null;
}

function validateEngagement(c: EngagementConfig, channel: AutomationChannel): string | null {
    if (c.items.length > MAX_ACTIVITIES) return `Max ${MAX_ACTIVITIES} activities`;
    for (const [i, a] of c.items.entries()) {
        const name = a.name.trim() || `Activity ${i + 1}`;
        if (channel === "web" && !a.groups.length) return `"${name}": pick at least one group`;
        if (!/^\d{1,2}:\d{2}$/.test(a.schedule.time)) return `"${name}": pick a time`;
        if (a.schedule.repeat === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(a.schedule.date)) return `"${name}": pick a date`;
        if (a.schedule.repeat === "weekly" && !a.schedule.days.length) return `"${name}": pick at least one weekday`;
        if (a.type === "daily_challenge" && !a.challenges.some((x) => x.trim())) return `"${name}": add at least one challenge`;
        if (a.type === "quiz") {
            if (!a.questions.length) return `"${name}": add at least one question`;
            for (const [qi, q] of a.questions.entries()) {
                const opts = q.options.filter((o) => o.trim());
                if (!q.question.trim()) return `"${name}" question ${qi + 1} is empty`;
                if (opts.length < 2) return `"${name}" question ${qi + 1}: add at least 2 options`;
                if (!q.options[q.correct]?.trim()) return `"${name}" question ${qi + 1}: mark the correct option`;
            }
        }
        if (a.type === "poll") {
            if (!a.question.trim()) return `"${name}": add the poll question`;
            const opts = a.options.filter((o) => o.trim());
            if (opts.length < 2 || opts.length > MAX_OPTIONS) return `"${name}": a poll needs 2–${MAX_OPTIONS} options`;
            if (new Set(opts.map((o) => o.trim().toLowerCase())).size !== opts.length) return `"${name}": poll options must be different`;
        }
    }
    return null;
}

function validateCommands(c: CommandsConfig): string | null {
    if (c.commands.length > MAX_COMMANDS) return `Max ${MAX_COMMANDS} commands`;
    if (!c.prefix.trim()) return "Command prefix can't be empty";
    const names = new Set<string>();
    for (const [i, cmd] of c.commands.entries()) {
        const name = slug(cmd.name);
        const label = name ? `${c.prefix}${name}` : `Command ${i + 1}`;
        if (!name) return `${label}: give it a name (letters, numbers, - or _)`;
        if (RESERVED.includes(name) || name === slug(c.cancel_word)) return `${label} is built in — pick another name`;
        if (names.has(name)) return `${label} is used twice`;
        names.add(name);
        if (cmd.action === "reply" && !cmd.reply_text.trim() && !cmd.media_url.trim()) return `${label}: add a reply`;
        if (cmd.media_url && !/^https?:\/\//i.test(cmd.media_url)) return `${label}: media link must start with http(s)://`;
        if (cmd.action === "flow") {
            if (!cmd.steps.length) return `${label}: add at least one step`;
            if (cmd.steps.length > MAX_STEPS) return `${label}: max ${MAX_STEPS} steps`;
            const ids = new Set(cmd.steps.map((s) => s.id));
            for (const [si, st] of cmd.steps.entries()) {
                const where = `${label} step ${si + 1}`;
                if (st.type === "question") {
                    if (!st.text.trim()) return `${where}: write the question`;
                    if (!slug(st.var)) return `${where}: give the answer a name`;
                    if (st.input === "options" && st.options.filter((o) => o.trim()).length < 2) return `${where}: add at least 2 options`;
                }
                if (st.type === "condition") {
                    if (!slug(st.cond_var)) return `${where}: pick which answer to check`;
                    for (const t of [st.then_go, st.else_go]) if (t !== "next" && t !== "end" && !ids.has(t)) return `${where}: points to a step that no longer exists`;
                }
                if (st.type === "action") {
                    if (st.notify.enabled && st.notify.number.replace(/\D/g, "").length < 8) return `${where}: enter a valid WhatsApp number for the alert`;
                    if (st.webhook.enabled && !/^https?:\/\//i.test(st.webhook.url)) return `${where}: webhook URL must start with http(s)://`;
                }
            }
        }
    }
    return null;
}

const keywordsNeeded = "Add at least one trigger keyword, or switch to \"every message\"";

/** Check and clean a card's config. Returns the config to store, or the first problem found. */
const prepare = (key: string, raw: unknown, enabled: boolean, channel: AutomationChannel): Prepared => {
    switch (key) {
        case "prompt_based": {
            const c = withPromptDefaults(raw);
            if (enabled && !c.system_prompt.trim()) return { problem: "Add a business prompt before enabling the automation" };
            if (c.system_prompt.length > 20_000 || c.knowledge_base.length > 50_000) return { problem: "Prompt or knowledge base is too long" };
            const clean: PromptAutomationConfig = {
                ...c,
                allowed_topics: cleanList(c.allowed_topics),
                restricted_topics: cleanList(c.restricted_topics),
                excluded_numbers: cleanList(c.excluded_numbers),
                reply_delay_seconds: Math.min(300, Math.max(0, Math.round(Number(c.reply_delay_seconds) || 0))),
                handover: {
                    ...c.handover,
                    keywords: cleanList(c.handover.keywords),
                    pause_hours: Math.min(720, Math.max(0, Number(c.handover.pause_hours) || 0)),
                },
            };
            return { config: clean, label: "Prompt automation" };
        }
        case "faq": {
            const c = withFaqDefaults(raw as FaqConfig);
            if (enabled && c.questions.length === 0) return { problem: "Add at least one question before enabling FAQ" };
            const problem = validateTree(c.questions, 1, "Main menu");
            if (problem) return { problem };
            if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { problem: "Add at least one trigger keyword" };
            const clean: FaqConfig = {
                ...c,
                trigger_keywords: cleanList(c.trigger_keywords),
                excluded_numbers: cleanList(c.excluded_numbers),
                session_timeout_minutes: Math.min(1440, Math.max(1, Math.round(Number(c.session_timeout_minutes) || 30))),
                human_option: { ...c.human_option, pause_hours: Math.min(720, Math.max(0, Number(c.human_option.pause_hours) || 0)) },
            };
            return { config: clean, label: "FAQ" };
        }
        case "invite_tracker": {
            const c: InviteTrackerConfig = withInviteDefaults(raw);
            const lb = c.leaderboard_command.trim().toLowerCase();
            const mine = c.my_invites_command.trim().toLowerCase();
            if (!lb || !mine) return { problem: "Both commands are required" };
            if (lb === mine) return { problem: "Leaderboard and my-invites commands must be different" };
            return {
                label: "Invite Tracker",
                config: {
                    ...c,
                    leaderboard_command: lb,
                    my_invites_command: mine,
                    top_n: Math.min(50, Math.max(1, Math.round(Number(c.top_n) || 10))),
                    milestones: {
                        ...c.milestones,
                        counts: Array.from(new Set(c.milestones.counts.map(Number).filter((n) => n > 0).map(Math.round))).sort((a, b) => a - b),
                    },
                },
            };
        }
        case "scheduled_actions": {
            const c = withScheduledDefaults(raw);
            const problem = validateScheduled(c);
            if (problem) return { problem };
            return {
                label: "Scheduled actions",
                config: {
                    ...c,
                    gap_seconds: Math.min(120, Math.max(1, Math.round(Number(c.gap_seconds) || 5))),
                    items: c.items.map((it) => ({ ...it, name: it.name.trim(), numbers: cleanList(it.numbers) })),
                },
            };
        }
        case "giveaway": {
            const c: GiveawayConfig = withGiveawayDefaults(raw);
            if (c.items.length > MAX_GIVEAWAYS) return { problem: `Max ${MAX_GIVEAWAYS} giveaways` };
            for (const [i, g] of c.items.entries()) {
                const name = g.name.trim() || `Giveaway ${i + 1}`;
                if (!g.prize.trim()) return { problem: `"${name}": add the prize` };
                if (!g.groups.length) return { problem: `"${name}": pick at least one group` };
                if (!g.keyword.trim()) return { problem: `"${name}": add an entry keyword` };
                if (!g.start_at || !g.end_at || g.end_at <= g.start_at) return { problem: `"${name}": end time must be after start time` };
                if (g.winners_count < 1 || g.winners_count > MAX_WINNERS) return { problem: `"${name}": winners must be 1–${MAX_WINNERS}` };
                // members react to the start announcement: without it nobody could ever enter
                if (g.require_reaction && !g.messages.start?.enabled) return { problem: `"${name}": "Must react" needs "Announce when the giveaway starts" on` };
            }
            return {
                label: "Giveaways",
                config: { ...c, items: c.items.map((g) => ({ ...g, name: g.name.trim(), prize: g.prize.trim(), keyword: g.keyword.trim().toLowerCase() })) },
            };
        }
        case "quiz_poll_challenge": {
            const c = withEngagementDefaults(raw);
            const problem = validateEngagement(c, channel);
            if (problem) return { problem };
            // drop empty options; keep the quiz "correct" index pointing at the same option
            const items = c.items.map((a) => {
                if (a.type === "poll") return { ...a, options: a.options.map((o) => o.trim()).filter(Boolean) };
                if (a.type === "quiz") {
                    return {
                        ...a,
                        questions: a.questions.map((q) => {
                            const kept = q.options.map((o, i) => ({ o: o.trim(), i })).filter((x) => x.o);
                            return { ...q, options: kept.map((x) => x.o), correct: Math.max(0, kept.findIndex((x) => x.i === q.correct)) };
                        }),
                    };
                }
                return { ...a, challenges: a.challenges.map((x) => x.trim()).filter(Boolean), done_keywords: cleanList(a.done_keywords) };
            });
            return { label: "Activities", config: { ...c, items } };
        }
        case "hate_speech_prevention": {
            const c: ModerationConfig = withModerationDefaults(raw);
            const words = Array.from(new Set(c.words.map((w) => w.trim().toLowerCase()).filter(Boolean)));
            if (words.length > MAX_WORDS) return { problem: `Max ${MAX_WORDS} blocked words` };
            if (enabled && !words.length && !c.ai.enabled) return { problem: "Add at least one blocked word (or turn on AI detection) before enabling" };
            if (c.ai.enabled && !c.ai.categories.length) return { problem: "Pick at least one AI category" };
            if (c.notify_admin.enabled && c.notify_admin.number.replace(/\D/g, "").length < 8) return { problem: "Enter a valid admin WhatsApp number" };
            return {
                label: "Moderation",
                config: {
                    ...c,
                    words,
                    strikes: {
                        ...c.strikes,
                        limit: Math.min(50, Math.max(1, Math.round(Number(c.strikes.limit) || 3))),
                        window_hours: Math.min(2160, Math.max(1, Math.round(Number(c.strikes.window_hours) || 24))),
                    },
                },
            };
        }
        case "automod": {
            const c: AutomodConfig = withAutomodDefaults(raw);
            const r = c.rules;
            const anyOn = Object.entries(r).some(([k, v]) => v.enabled && (k !== "media" || r.media.types.length > 0));
            if (enabled && !anyOn) return { problem: "Turn on at least one rule before enabling" };
            if (r.media.enabled && !r.media.types.length) return { problem: "Pick at least one media type to block (or turn that rule off)" };
            if (c.whitelist.length > MAX_LIST || r.links.allow.length > MAX_LIST) return { problem: `Max ${MAX_LIST} entries per list` };
            if (c.notify_admin.enabled && c.notify_admin.number.replace(/\D/g, "").length < 8) return { problem: "Enter a valid admin WhatsApp number" };
            const domain = (s: string) => s.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "");
            return {
                label: "Automod",
                config: {
                    ...c,
                    whitelist: cleanList(c.whitelist).map((p) => p.replace(/\D/g, "")).filter((p) => p.length >= 8),
                    rules: {
                        ...r,
                        links: { ...r.links, allow: Array.from(new Set(cleanList(r.links.allow).map(domain).filter(Boolean))) },
                        mentions: { ...r.mentions, max: clampInt(r.mentions.max, 5, 1, 256) },
                        long_message: { ...r.long_message, max_chars: clampInt(r.long_message.max_chars, 1500, 50, 65000) },
                        caps: { ...r.caps, percent: clampInt(r.caps.percent, 70, 30, 100) },
                        emoji: { ...r.emoji, max: clampInt(r.emoji.max, 15, 1, 500) },
                        duplicate: { ...r.duplicate, limit: clampInt(r.duplicate.limit, 2, 1, 20), minutes: clampInt(r.duplicate.minutes, 10, 1, 1440) },
                        flood: { ...r.flood, max_messages: clampInt(r.flood.max_messages, 5, 2, 100), seconds: clampInt(r.flood.seconds, 10, 3, 600) },
                    },
                    strikes: {
                        ...c.strikes,
                        limit: clampInt(c.strikes.limit, 3, 1, 50),
                        window_hours: clampInt(c.strikes.window_hours, 24, 1, 2160),
                    },
                },
            };
        }
        case "command_based": {
            const c = withCommandsDefaults(raw);
            const problem = validateCommands(c);
            if (problem) return { problem };
            return {
                label: "Commands",
                config: {
                    ...c,
                    admin_numbers: cleanList(c.admin_numbers),
                    commands: c.commands.map((cmd) => ({
                        ...cmd,
                        name: slug(cmd.name),
                        aliases: cleanList(cmd.aliases).map((a) => a.toLowerCase()),
                        steps: cmd.steps.map((st) => ({ ...st, var: slug(st.var), cond_var: slug(st.cond_var), options: st.options.map((o) => o.trim()).filter(Boolean) })),
                    })),
                },
            };
        }
        case "lead_capture": {
            const c: LeadCaptureConfig = withLeadCaptureDefaults(raw);
            if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { problem: keywordsNeeded };
            if (c.followup.enabled && !c.followup.message.trim()) return { problem: "Add a follow-up message, or turn follow-up off" };
            return {
                label: "Lead capture",
                config: {
                    ...c,
                    trigger_keywords: cleanList(c.trigger_keywords),
                    excluded_numbers: cleanList(c.excluded_numbers),
                    followup: { ...c.followup, after_hours: Math.min(720, Math.max(1, Math.round(Number(c.followup.after_hours) || 24))) },
                },
            };
        }
        case "conversation_tags": {
            const c: ConversationTagsConfig = withConversationTagsDefaults(raw);
            return { label: "Sentiment & intent tagging", config: { ...c, excluded_numbers: cleanList(c.excluded_numbers) } };
        }
        case "business_hours": {
            const c: BusinessHoursConfig = withBusinessHoursDefaults(raw);
            if (!c.away_message.trim()) return { problem: "Add an away message" };
            try {
                new Intl.DateTimeFormat("en-US", { timeZone: c.timezone });
            } catch {
                return { problem: `Unknown timezone "${c.timezone}"` };
            }
            const hhmm = /^([01]?\d|2[0-3]):[0-5]\d$|^24:00$/;
            for (const [day, h] of Object.entries(c.hours)) {
                if (h?.enabled && (!hhmm.test(String(h.open)) || !hhmm.test(String(h.close)))) return { problem: `Set an opening and closing time for ${day}` };
            }
            return {
                label: "Business hours",
                config: { ...c, excluded_numbers: cleanList(c.excluded_numbers), cooldown_hours: Math.min(720, Math.max(0, Number(c.cooldown_hours) || 0)) },
            };
        }
        case "booking_requests": {
            const c: BookingRequestsConfig = withBookingRequestsDefaults(raw);
            if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { problem: keywordsNeeded };
            if (!c.ask_date_message.trim() || !c.ask_time_message.trim() || !c.confirmation_message.trim()) return { problem: "All three messages are required" };
            return { label: "Booking requests", config: { ...c, trigger_keywords: cleanList(c.trigger_keywords), excluded_numbers: cleanList(c.excluded_numbers) } };
        }
        case "support_tickets": {
            const c: SupportTicketsConfig = withSupportTicketsDefaults(raw);
            if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { problem: keywordsNeeded };
            if (!c.ask_details_message.trim() || !c.confirmation_message.trim()) return { problem: "Both messages are required" };
            return { label: "Support tickets", config: { ...c, trigger_keywords: cleanList(c.trigger_keywords), excluded_numbers: cleanList(c.excluded_numbers) } };
        }
        case "feedback_requests": {
            const c: FeedbackRequestsConfig = withFeedbackRequestsDefaults(raw);
            if (!c.question_message.trim() || !c.thank_you_message.trim()) return { problem: "Both messages are required" };
            return {
                label: "Feedback requests",
                // 0 is valid (ask right after resolving); only a non-number falls back to 1
                config: { ...c, excluded_numbers: cleanList(c.excluded_numbers), after_hours: Math.min(168, Math.max(0, Math.round(Number.isFinite(Number(c.after_hours)) ? Number(c.after_hours) : 1))) },
            };
        }
        case "group_welcome": {
            const c: GroupWelcomeConfig = withGroupWelcomeDefaults(raw);
            if (!c.welcome_message.trim()) return { problem: "Add a welcome message" };
            return { label: "Group welcome", config: { ...c, excluded_numbers: cleanList(c.excluded_numbers) } };
        }
        case "drip_campaigns": {
            const c: DripCampaignsConfig = withDripCampaignsDefaults(raw);
            if (c.steps.length === 0) return { problem: "Add at least one step to the sequence" };
            if (c.steps.some((s) => !s.message.trim())) return { problem: "Every step needs a message" };
            if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { problem: keywordsNeeded };
            return {
                label: "Drip campaigns",
                config: {
                    ...c,
                    trigger_keywords: cleanList(c.trigger_keywords),
                    excluded_numbers: cleanList(c.excluded_numbers),
                    steps: c.steps.map((s) => ({ ...s, delay_hours: Math.max(0, Math.round(Number(s.delay_hours) || 0)) })),
                },
            };
        }
        case "auto_translation": {
            const c: AutoTranslationConfig = withAutoTranslationDefaults(raw);
            if (!c.target_language.trim()) return { problem: "Set a target language" };
            return { label: "Auto translation", config: { ...c, excluded_numbers: cleanList(c.excluded_numbers) } };
        }
        case "re_engagement": {
            const c: ReEngagementConfig = withReEngagementDefaults(raw);
            if (!c.message.trim()) return { problem: "Add a check-in message" };
            return {
                label: "Re-engagement",
                config: {
                    ...c,
                    excluded_numbers: cleanList(c.excluded_numbers),
                    inactive_after_days: Math.min(365, Math.max(1, Math.round(Number(c.inactive_after_days) || 14))),
                    cooldown_days: Math.min(730, Math.max(1, Math.round(Number(c.cooldown_days) || 90))),
                },
            };
        }
        case "weekly_digest": {
            const c: WeeklyDigestConfig = withWeeklyDigestDefaults(raw);
            // the worker only sends to 8+ digit numbers (server/automations/weekly-digest): refuse shorter ones here
            if (c.recipient.replace(/\D/g, "").length < 8) return { problem: "Add a recipient WhatsApp number, with country code" };
            try {
                new Intl.DateTimeFormat("en-US", { timeZone: c.timezone });
            } catch {
                return { problem: "Pick a valid timezone" };
            }
            if (c.schedule.repeat === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(c.schedule.date ?? "")) return { problem: "Pick a date" };
            if (!Object.values(c.sections).some(Boolean)) return { problem: "Include at least one section" };
            if (c.schedule.repeat === "weekly" && c.schedule.days.length === 0) return { problem: "Pick at least one day" };
            return { label: "Weekly digest", config: c };
        }
        default:
            return { problem: `"${key}" has no config to save here` };
    }
};

// ─── Writing ──────────────────────────────────────────────────────────────────

export type SavedCard = { key: string; enabled: boolean; channel: AutomationChannel; message: string };

/**
 * Validate and save a card's config (same checks as the dashboard editor).
 * `enabled` left out keeps the card's current on/off state.
 */
export const saveAutomationCard = async (
    key: string,
    config: unknown,
    enabled?: boolean,
    channel?: AutomationChannel
): Promise<ServiceResult<SavedCard>> => {
    const item = getCatalogItem(key);
    if (!item) return unknownCard(key);
    if (key === "conditions_based") {
        return errResult("invalid_input", "Conditional flows are saved one by one: use /v1/flows (MCP: automation_save_flow). Switch the card with /v1/automations/conditions_based/enabled.");
    }
    if (config !== undefined && config !== null && (typeof config !== "object" || Array.isArray(config))) {
        return errResult("invalid_input", "config must be an object");
    }
    const current = await readAutomationRow(key);
    if (current.error !== undefined) return current;
    const on = enabled ?? current.data.enabled;
    const ch = channel ?? current.data.channel;

    let prepared: Prepared;
    try {
        prepared = prepare(key, config ?? {}, on, ch);
    } catch (e) {
        return errResult("invalid_input", `config has the wrong shape: ${e instanceof Error ? e.message : String(e)}`);
    }
    if ("problem" in prepared) return errResult("invalid_input", prepared.problem);

    const { error } = await getDb()
        .from("automations")
        .upsert({ key, platform: "whatsapp", enabled: on, config: prepared.config, ...(channel ? { channel } : {}) });
    if (error) return errResult("internal", error.message);
    return okResult({ key, enabled: on, channel: ch, message: `${prepared.label} saved` });
};

/**
 * Switch a card on or off. Upserts, so a card that was never saved still switches.
 * "conditions_based" keeps its switch in automation_settings.
 */
export const setAutomationCardEnabled = async (
    key: string,
    enabled: boolean,
    channel?: AutomationChannel
): Promise<ServiceResult<{ key: string; enabled: boolean; message: string }>> => {
    const item = getCatalogItem(key);
    if (!item) return unknownCard(key);
    if (item.status !== "ready") return errResult("invalid_input", `${item.title} is coming soon`);
    if (typeof enabled !== "boolean") return errResult("invalid_input", "enabled must be true or false");

    const db = getDb();
    if (key === "conditions_based") {
        const { error } = await db
            .from("automation_settings")
            .upsert({ platform: "whatsapp", conditional_enabled: enabled, updated_at: new Date().toISOString() }, { onConflict: "platform" });
        if (error) return errResult("internal", error.message);
        if (channel) await db.from("automations").upsert({ key, platform: "whatsapp", channel });
    } else {
        if (enabled) {
            // the same checks as saving with the editor: a card is not switched on half set up (a prompt-based card
            // with no prompt, a drip campaign still holding the sample messages, a digest with no recipient)
            const row = await readAutomationRow(key);
            if (row.error !== undefined) return row;
            let prepared: Prepared;
            try {
                prepared = prepare(key, row.data.config ?? {}, true, channel ?? row.data.channel);
            } catch (e) {
                return errResult("invalid_input", `Saved settings have the wrong shape: ${e instanceof Error ? e.message : String(e)}`);
            }
            if ("problem" in prepared) return errResult("invalid_input", prepared.problem);
        }
        const { error } = await db
            .from("automations")
            .upsert({ key, platform: "whatsapp", enabled, ...(channel ? { channel } : {}) });
        if (error) return errResult("internal", error.message);
    }
    return okResult({ key, enabled, message: `${item.title} ${enabled ? "enabled" : "disabled"}` });
};
