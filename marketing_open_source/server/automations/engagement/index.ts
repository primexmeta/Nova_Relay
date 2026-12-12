import { log } from "../../config";
import type { Channel, ChatSender } from "../../channels/types";
import { activeContacts, senderForChannel } from "../../channels";
import { deleteAutomationState, getAutomation, getAutomationState, listAutomationState, setAutomationState } from "../store";
import { mentionOf } from "../group-event";
import { zonedNow, weekdayOf } from "../lib/time";
import { isDue, nextRuns, previousFireDate } from "../lib/schedule";
import { normalizeEngagementConfig, type Activity, type DailyChallenge, type EngagementConfig, type Poll as PollActivity, type Quiz } from "./config";
import {
    boardText, challengeForDate, liveStreak, matchesCommand, parseAnswer, pollResultsText, questionIndexFor, quizPollTitle,
    quizRevealText, quizText, recordDone, render, startsWithKeyword, tallyVotes, type BoardRow, type ScoreData, type StreakData,
} from "./logic";

export * from "./config";
export * from "./logic";

export const ENGAGEMENT_KEY = "quiz_poll_challenge";

/**
 * On the Meta API channel there are no groups: every activity runs in one shared
 * "scope" and each post goes to every contact who messaged in the last 24 hours
 * (Meta's free-form window). Streaks, points and leaderboards are then global.
 */
export const META_SCOPE = "meta";

/*
 * State keys (automation_state, key 'quiz_poll_challenge'); <g> is a group id on
 * web and META_SCOPE on Meta:
 *   slot:<a>|<g>                 last scheduled date posted
 *   posted:<a>|<g>               daily challenge posted today {date, challenge}
 *   streak:<a>|<g>|<member>      StreakData
 *   round:<a>|<g>                open quiz/poll round
 *   ans:<a>|<g>|<round>|<voter>  quiz answer (first one counts)
 *   vote:<a>|<g>|<round>|<voter> poll selection (latest counts)
 *   score:<a>|<g>|<member>       ScoreData
 *   qn:<a>                       quiz rounds asked so far
 *   poll:<messageId>             → which activity/round a poll / interactive menu belongs to
 */

interface Round {
    round_id: string;
    q_index?: number;
    /** id of (one of) the menu messages; absent when the channel fell back to a text menu */
    poll_id?: string;
    posted_at: number;
    closes_at: number | null;
    closed?: boolean;
}

interface PollLink { activity_id: string; group_id: string; round_id: string; labels: string[] }

const DAY_NAMES = { sun: "Sunday", mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday" };

const get = <T>(k: string) => getAutomationState<T>(ENGAGEMENT_KEY, k);
const set = (k: string, v: unknown) => setAutomationState(ENGAGEMENT_KEY, k, v);
const list = <T>(prefix: string) => listAutomationState<T>(ENGAGEMENT_KEY, prefix);

const randomInt = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0]! % n;

export interface EngagementAutomation { enabled: boolean; channel: Channel; config: EngagementConfig }

export const loadEngagement = async (): Promise<EngagementAutomation> => {
    const row = await getAutomation(ENGAGEMENT_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeEngagementConfig(row?.config) };
};

/** Where an activity runs: its groups on web, the single shared scope on Meta. */
const scopesFor = (a: Activity, channel: Channel): string[] => (channel === "meta" ? [META_SCOPE] : a.groups.map((g) => g.id));

/** The chats a post for `scope` goes to. */
const recipientsFor = async (sender: ChatSender, scope: string): Promise<string[]> =>
    sender.channel === "meta" ? (await activeContacts()).map((c) => c.chatId) : [scope];

const broadcast = async (sender: ChatSender, recipients: string[], text: string, mentions: string[] = []) => {
    for (const chatId of recipients) {
        await sender.sendText(chatId, text, mentions.length ? { mentions } : undefined).catch((e) =>
            log.error(`[Engagement] send to ${chatId}: ${e instanceof Error ? e.message : e}`));
    }
};

/** Sends a tap-to-choose menu to every recipient and links each message to the round. */
const sendMenus = async (sender: ChatSender, recipients: string[], title: string, labels: string[], multiple: boolean, link: Omit<PollLink, "labels">) => {
    let firstId: string | undefined;
    for (const chatId of recipients) {
        try {
            const sent = await sender.sendMenu(chatId, title, labels, { multiple });
            if (sent.id) {
                await set(`poll:${sent.id}`, { ...link, labels } satisfies PollLink);
                firstId ??= sent.id;
            }
        } catch (e) {
            log.error(`[Engagement] menu to ${chatId}: ${e instanceof Error ? e.message : e}`);
        }
    }
    return firstId;
};

// ─── posting ─────────────────────────────────────────────────────────────────

const postChallenge = async (sender: ChatSender, a: DailyChallenge, scope: string, recipients: string[], date: string) => {
    const challenge = challengeForDate(a.challenges, date);
    if (!challenge || !recipients.length) return false;
    await broadcast(sender, recipients, render(a.intro, { challenge, date: date.split("-").reverse().join("-"), day: DAY_NAMES[weekdayOf(date)] }));
    await set(`posted:${a.id}|${scope}`, { date, challenge });
    return true;
};

const postQuiz = async (sender: ChatSender, a: Quiz, scope: string, recipients: string[]) => {
    if (!a.questions.length || !recipients.length) return false;
    // close a round still open from last time before asking the next question
    await closeRound(sender, a, scope);
    const n = (await get<{ n: number }>(`qn:${a.id}`))?.n ?? 0;
    const qi = questionIndexFor(a.questions.length, a.order, n, randomInt);
    const q = a.questions[qi]!;
    const round_id = `${Date.now()}`;
    let poll_id: string | undefined;
    if (a.format === "poll") {
        poll_id = await sendMenus(sender, recipients, quizPollTitle(q), q.options, false, { activity_id: a.id, group_id: scope, round_id });
        await broadcast(sender, recipients, `⏱️ You have ${a.answer_minutes} min — first answer counts!`);
    } else {
        await broadcast(sender, recipients, quizText(q, a.answer_minutes));
    }
    await set(`round:${a.id}|${scope}`, { round_id, q_index: qi, poll_id, posted_at: Date.now(), closes_at: Date.now() + a.answer_minutes * 60_000 } satisfies Round);
    await set(`qn:${a.id}`, { n: n + 1 });
    return true;
};

const postPoll = async (sender: ChatSender, a: PollActivity, scope: string, recipients: string[]) => {
    if (!a.question || a.options.length < 2 || !recipients.length) return false;
    await closeRound(sender, a, scope);
    const round_id = `${Date.now()}`;
    const poll_id = await sendMenus(sender, recipients, a.question, a.options, a.allow_multiple, { activity_id: a.id, group_id: scope, round_id });
    await set(`round:${a.id}|${scope}`, {
        round_id, poll_id, posted_at: Date.now(),
        closes_at: a.close_after_hours > 0 ? Date.now() + a.close_after_hours * 3_600_000 : null,
    } satisfies Round);
    return true;
};

const post = async (sender: ChatSender, a: Activity, scope: string, date: string) => {
    const recipients = await recipientsFor(sender, scope);
    return a.type === "daily_challenge" ? postChallenge(sender, a, scope, recipients, date)
        : a.type === "quiz" ? postQuiz(sender, a, scope, recipients)
            : postPoll(sender, a, scope, recipients);
};

/** Quiz: reveal the answer and award points. Poll: post results. No-op if nothing open. */
const closeRound = async (sender: ChatSender, a: Quiz | PollActivity, scope: string) => {
    const round = await get<Round>(`round:${a.id}|${scope}`);
    if (!round || round.closed) return;
    await set(`round:${a.id}|${scope}`, { ...round, closed: true });
    const recipients = await recipientsFor(sender, scope);

    if (a.type === "quiz") {
        const q = a.questions[round.q_index ?? -1];
        if (!q) return;
        const answers = await list<{ option: number; name?: string }>(`ans:${a.id}|${scope}|${round.round_id}|`);
        const prefix = `ans:${a.id}|${scope}|${round.round_id}|`.length;
        const correct: string[] = [];
        for (const ans of answers) {
            const who = ans.state_key.slice(prefix);
            const ok = ans.data.option === q.correct;
            if (ok) correct.push(who);
            const key = `score:${a.id}|${scope}|${who}`;
            const s = (await get<ScoreData>(key)) ?? { points: 0, correct: 0, answered: 0 };
            await set(key, { points: s.points + (ok ? a.points_per_correct : 0), correct: s.correct + (ok ? 1 : 0), answered: s.answered + 1, name: ans.data.name ?? s.name } satisfies ScoreData);
        }
        const { text, mentions } = quizRevealText(q, correct, answers.length);
        await broadcast(sender, recipients, text, mentions);
        await deleteAutomationState(ENGAGEMENT_KEY, `ans:${a.id}|${scope}|${round.round_id}|`);
    } else {
        if (a.close_after_hours === 0) return;
        const votes = await list<{ options: number[] }>(`vote:${a.id}|${scope}|${round.round_id}|`);
        const voted = votes.filter((v) => v.data.options.length);
        await broadcast(sender, recipients, pollResultsText(a.question, a.options, tallyVotes(a.options, voted.map((v) => v.data.options)), voted.length));
    }
};

// ─── ticker ──────────────────────────────────────────────────────────────────

/** Once a minute: close rounds that are due and post what is scheduled, on whichever channel the card uses. */
export const tickEngagement = async (now: Date): Promise<void> => {
    const { enabled, channel, config } = await loadEngagement();
    if (!enabled) return;
    const sender = await senderForChannel(channel);
    if (!sender) return;
    const z = zonedNow(now, config.timezone);
    for (const a of config.items) {
        if (!a.enabled) continue;
        for (const scope of scopesFor(a, channel)) {
            try {
                if (a.type !== "daily_challenge") {
                    const round = await get<Round>(`round:${a.id}|${scope}`);
                    if (round && !round.closed && round.closes_at && round.closes_at <= now.getTime()) await closeRound(sender, a, scope);
                }
                const slot = await get<{ date: string }>(`slot:${a.id}|${scope}`);
                if (!isDue(a.schedule, z, slot?.date)) continue;
                await set(`slot:${a.id}|${scope}`, { date: z.date });
                await post(sender, a, scope, z.date);
                log.info(`[Engagement] Posted ${a.type} "${a.name}" in ${scope} (${channel})`);
            } catch (e) {
                log.error(`[Engagement] ${a.name} in ${scope}: ${e instanceof Error ? e.message : e}`);
            }
        }
    }
};

// ─── incoming ────────────────────────────────────────────────────────────────

const streakBoard = async (a: DailyChallenge, scope: string, today: string) => {
    const prev = previousFireDate(a.schedule, today);
    const prefix = `streak:${a.id}|${scope}|`;
    const rows: BoardRow[] = (await list<StreakData>(prefix)).map((r) => ({
        id: r.state_key.slice(prefix.length), name: r.data.name,
        value: liveStreak(r.data, today, prev), detail: `best ${r.data.best}, total ${r.data.total}`,
    }));
    return rows;
};

const scoreBoard = async (a: Quiz, scope: string) => {
    const prefix = `score:${a.id}|${scope}|`;
    return (await list<ScoreData>(prefix)).map((r): BoardRow => ({
        id: r.state_key.slice(prefix.length), name: r.data.name, value: r.data.points, detail: `${r.data.correct}/${r.data.answered} correct`,
    }));
};

/** A text message in a group (web) or a DM (Meta). */
export interface EngagementEvent {
    chatId: string;
    senderId: string;
    senderName?: string;
    body: string;
    /** the incoming message id — for quoting / reacting */
    messageId: string;
}

/** Returns true when an activity used the message. */
export const handleEngagementMessage = async (sender: ChatSender, ev: EngagementEvent): Promise<boolean> => {
    const { enabled, channel, config } = await loadEngagement();
    if (!enabled || channel !== sender.channel) return false;
    const scope = channel === "meta" ? META_SCOPE : ev.chatId;
    const today = zonedNow(new Date(), config.timezone).date;
    const reply = (text: string, mentions: string[] = []) =>
        sender.sendText(ev.chatId, text, { quotedMessageId: ev.messageId, ...(mentions.length ? { mentions } : {}) });
    const react = (emoji: string) => sender.react(ev.chatId, ev.messageId, emoji).catch(() => {});

    for (const a of config.items) {
        if (!a.enabled || (channel === "web" && !a.groups.some((g) => g.id === ev.chatId))) continue;

        if (a.type === "daily_challenge") {
            if (matchesCommand(ev.body, a.leaderboard_command)) {
                const { text, mentions } = boardText("🔥 *Challenge streaks*", await streakBoard(a, scope, today), "day streak", "No one has completed a challenge yet. Be the first! 💪");
                await reply(text, mentions);
                return true;
            }
            if (!startsWithKeyword(ev.body, a.done_keywords)) continue;
            const posted = await get<{ date: string }>(`posted:${a.id}|${scope}`);
            if (posted?.date !== today) continue;
            const key = `streak:${a.id}|${scope}|${ev.senderId}`;
            const { data, counted } = recordDone(await get<StreakData>(key), today, previousFireDate(a.schedule, today));
            if (!counted) return true;
            await set(key, { ...data, name: ev.senderName ?? data.name });
            if (a.ack === "react") await react("🔥");
            else if (a.ack === "reply") await reply(`✅ Nice work ${ev.senderName || mentionOf(ev.senderId)}! 🔥 ${data.streak} day streak.`);
            return true;
        }

        if (a.type === "quiz") {
            if (matchesCommand(ev.body, a.leaderboard_command)) {
                const { text, mentions } = boardText(`🧠 *${a.name} — leaderboard*`, await scoreBoard(a, scope), "pts", "No points yet — answer the next quiz! 🧠");
                await reply(text, mentions);
                return true;
            }
            const round = await get<Round>(`round:${a.id}|${scope}`);
            // typed answers count for text quizzes, and whenever the channel had to send a text menu
            if (!round || round.closed || (a.format !== "text" && round.poll_id)) continue;
            const q = a.questions[round.q_index ?? -1];
            const choice = q ? parseAnswer(ev.body, q.options) : null;
            if (choice === null) continue;
            const key = `ans:${a.id}|${scope}|${round.round_id}|${ev.senderId}`;
            if (!(await get(key))) {
                await set(key, { option: choice, name: ev.senderName, at: Date.now() });
                await react("📝");
            }
            return true;
        }
    }
    return false;
};

/** A tap on one of our quiz/poll menus. Returns false when the menu isn't ours. */
export const handleEngagementVote = async (pollMessageId: string, voterId: string, selected: string[], voterName?: string): Promise<boolean> => {
    const link = await get<PollLink>(`poll:${pollMessageId}`);
    if (!link) return false;
    const { config } = await loadEngagement();
    const a = config.items.find((x) => x.id === link.activity_id);
    const round = await get<Round>(`round:${link.activity_id}|${link.group_id}`);
    if (!a || !round || round.closed || round.round_id !== link.round_id) return true;
    const picked = selected.map((s) => link.labels.indexOf(s)).filter((i) => i >= 0);

    if (a.type === "quiz") {
        const key = `ans:${a.id}|${link.group_id}|${round.round_id}|${voterId}`;
        if (picked.length && !(await get(key))) await set(key, { option: picked[0], name: voterName, at: Date.now() });
    } else if (a.type === "poll") {
        await set(`vote:${a.id}|${link.group_id}|${round.round_id}|${voterId}`, { options: picked, at: Date.now() });
    }
    return true;
};

// ─── dashboard ───────────────────────────────────────────────────────────────

export interface ActivityPreview {
    id: string;
    next_runs: string[];
    sample: string;
    warning?: string;
    boards: Array<{ group_id: string; group_name: string; title: string; rows: BoardRow[] }>;
}

export interface EngagementPreview {
    items: ActivityPreview[];
    channel: Channel;
    /** Meta only: how many contacts are inside the 24h window right now */
    audience?: number;
}

export const previewEngagement = async (rawConfig: unknown, channelOverride?: Channel): Promise<EngagementPreview> => {
    const cfg = normalizeEngagementConfig(rawConfig);
    const channel = channelOverride ?? (await loadEngagement()).channel;
    const now = new Date();
    const today = zonedNow(now, cfg.timezone).date;
    const audience = channel === "meta" ? (await activeContacts(now.getTime())).length : undefined;

    const boardFor = async (a: Activity, scope: string, name: string) => {
        if (a.type === "daily_challenge") return { group_id: scope, group_name: name, title: "Streaks", rows: (await streakBoard(a, scope, today)).filter((r) => r.value > 0).sort((x, y) => y.value - x.value).slice(0, 5) };
        if (a.type === "quiz") return { group_id: scope, group_name: name, title: "Points", rows: (await scoreBoard(a, scope)).filter((r) => r.value > 0).sort((x, y) => y.value - x.value).slice(0, 5) };
        const round = await get<Round>(`round:${a.id}|${scope}`);
        const votes = round ? await list<{ options: number[] }>(`vote:${a.id}|${scope}|${round.round_id}|`) : [];
        const counts = tallyVotes(a.options, votes.map((v) => v.data.options));
        return {
            group_id: scope, group_name: name, title: round ? (round.closed ? "Last poll (closed)" : "Current poll") : "No poll yet",
            rows: round ? a.options.map((o, i) => ({ id: `${i}`, name: o, value: counts[i] ?? 0 })) : [],
        };
    };

    return {
        channel,
        audience,
        items: await Promise.all(cfg.items.map(async (a): Promise<ActivityPreview> => {
            const firstScope = scopesFor(a, channel)[0];
            const slot = firstScope ? (await get<{ date: string }>(`slot:${a.id}|${firstScope}`))?.date : undefined;
            let sample = "";
            let warning: string | undefined;
            if (a.type === "daily_challenge") {
                const date = nextRuns(a.schedule, cfg.timezone, now, 1, slot)[0];
                const d = date ? zonedNow(date, cfg.timezone).date : today;
                const c = challengeForDate(a.challenges, d);
                sample = c ? render(a.intro, { challenge: c, date: d.split("-").reverse().join("-"), day: DAY_NAMES[weekdayOf(d)] }) : "";
                if (!c) warning = "Add at least one challenge";
            } else if (a.type === "quiz") {
                const q = a.questions[0];
                sample = q ? (a.format === "poll" ? `[Poll] ${quizPollTitle(q)}\n${q.options.map((o) => `○ ${o}`).join("\n")}` : quizText(q, a.answer_minutes)) : "";
                if (!q) warning = "Add at least one question with 2+ options";
            } else {
                sample = a.question ? `[Poll] ${a.question}\n${a.options.map((o) => `○ ${o}`).join("\n")}` : "";
                if (!a.question || a.options.length < 2) warning = "Add a question and at least 2 options";
            }
            if (channel === "web" && !a.groups.length) warning = "Pick at least one group";
            if (channel === "meta" && audience === 0) warning = "No contacts in the 24h window yet — posts go to people who messaged recently";

            const boards = channel === "meta"
                ? [await boardFor(a, META_SCOPE, "Meta API contacts")]
                : await Promise.all(a.groups.slice(0, 5).map((g) => boardFor(a, g.id, g.name)));
            return { id: a.id, next_runs: nextRuns(a.schedule, cfg.timezone, now, 3, slot).map((d) => d.toISOString()), sample, warning, boards };
        })),
    };
};

/** "Post now" from the dashboard — really posts in every group (web) or to every recent contact (Meta). */
export const postActivityNow = async (sender: ChatSender, rawConfig: unknown, id: string) => {
    const cfg = normalizeEngagementConfig(rawConfig);
    const a = cfg.items.find((x) => x.id === id);
    if (!a) throw new Error("Activity not found");
    const scopes = scopesFor(a, sender.channel);
    if (!scopes.length) throw new Error("Pick at least one group");
    if (sender.channel === "meta" && !(await activeContacts()).length) {
        throw new Error("No contacts have messaged in the last 24 hours — Meta only allows free-form messages inside that window");
    }
    const today = zonedNow(new Date(), cfg.timezone).date;
    let posted = 0;
    for (const scope of scopes) if (await post(sender, a, scope, today)) posted++;
    if (!posted) throw new Error("Nothing to post — check the challenges / questions / options");
    return { posted };
};
