// Giveaway, Quiz/Poll/Challenge and Scheduled actions through their minute ticks with a controlled `now`
// and a fake WhatsApp client. Cards are saved through the dashboard's service. Temporary DATA_DIR.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { BOT, createFakeClient } from "../../../tests/fake-wa-client";

// the "QR-linked" client the modules see (getWhatsAppClient / senderForChannel)
const wa = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("../../config/src/whatsapp", async (importOriginal) => {
    const real = await importOriginal<typeof import("../../config/src/whatsapp")>();
    return { ...real, getIsClientReady: () => !!wa.client, getWhatsAppClient: () => wa.client };
});

const { saveAutomationCard } = await import("../../data/src/automation/cards");
const { markOptedOut } = await import("../../data/src/optOuts/optOuts");
const { clearIdFormCache } = await import("../automod/ids");
const { handleGiveawayMessage, handleGiveawayReaction, tickGiveaways } = await import("./index");
const { handleEngagementMessage, handleEngagementVote, tickEngagement } = await import("../engagement");
const { tickScheduledActions } = await import("../scheduled-actions");
const { webSender } = await import("../../channels/web");
const { groupMessage } = await import("../../../tests/fake-wa-client");

const G1 = "120363400000000001@g.us";
const G2 = "120363400000000002@g.us";

const save = async (key: string, config: Record<string, unknown>, enabled = true) => {
    const r = await saveAutomationCard(key, config, enabled);
    expect(r.error).toBeUndefined();
};

beforeEach(() => clearIdFormCache());
afterEach(() => {
    vi.useRealTimers();
    wa.client = null;
});

describe("giveaway", () => {
    const giveaway = (extra: Record<string, unknown> = {}) => ({
        timezone: "Asia/Kolkata",
        items: [{
            id: "gw1", name: "Phone", prize: "iPhone", keyword: "#JOIN", groups: [{ id: G1, name: "Fans" }],
            start_at: "2026-12-20T10:00", end_at: "2026-12-21T10:00", winners_count: 1,
            require_reaction: true, reaction_emoji: "❤️", ack: "react", ...extra,
        }],
    });

    test("saving 'must react' without the start announcement is refused", async () => {
        const r = await saveAutomationCard("giveaway", giveaway({ messages: { start: { enabled: false, text: "x" } } }), true);
        expect(r.error).toBe("invalid_input");
        expect(r.error !== undefined && r.message).toContain("Announce when the giveaway starts");
    });

    test("start once, react + keyword to enter, draw and announce once", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const fake = createFakeClient({ groups: { [G1]: { name: "Fans", participants: [] } }, lid: { "919811111111@c.us": "60001@lid", [BOT]: "70000@lid" } });
        wa.client = fake.client;
        await save("giveaway", giveaway());

        await tickGiveaways(fake.client, new Date("2026-12-20T04:29:00Z")); // 09:59 IST
        expect(fake.sent).toHaveLength(0);
        await tickGiveaways(fake.client, new Date("2026-12-20T04:30:00Z")); // 10:00 IST
        await tickGiveaways(fake.client, new Date("2026-12-20T04:31:00Z"));
        expect(fake.sent).toHaveLength(1);
        const start = fake.sent[0]!;
        expect(start.chatId).toBe(G1);
        expect(String(start.content)).toContain("Send *#join* in this group");

        vi.setSystemTime(new Date("2026-12-20T05:00:00Z"));
        // keyword before reacting → told to react first, not entered
        const early = groupMessage(G1, "919811111111@c.us", "#join");
        expect(await handleGiveawayMessage(fake.client, early.ev)).toBe(true);
        expect(fake.texts().at(-1)).toContain("react to the giveaway message first ❤️");

        // the reaction arrives from the @lid form, on the start message id with another participant suffix, without the emoji selector
        const reactedId = start.id.replace(`_${BOT}`, "_70000@lid");
        expect(await handleGiveawayReaction({ chatId: G1, messageId: reactedId, senderId: "60001@lid", emoji: "❤" })).toBe(true);
        // wrong emoji from someone else does not count
        await handleGiveawayReaction({ chatId: G1, messageId: start.id, senderId: "919822222222@c.us", emoji: "👍" });

        const entry = groupMessage(G1, "919811111111@c.us", "#JOIN me");
        expect(await handleGiveawayMessage(fake.client, entry.ev)).toBe(true);
        expect(entry.state.reactions).toEqual(["✅"]);
        const other = groupMessage(G1, "919822222222@c.us", "#join");
        await handleGiveawayMessage(fake.client, other.ev);
        expect(other.state.reactions).toEqual([]);
        // not a keyword / other group: not ours
        expect(await handleGiveawayMessage(fake.client, groupMessage(G1, "919833333333@c.us", "#joined").ev)).toBe(false);
        expect(await handleGiveawayMessage(fake.client, groupMessage(G2, "919833333333@c.us", "#join").ev)).toBe(false);

        const sentBeforeDraw = fake.sent.length;
        await tickGiveaways(fake.client, new Date("2026-12-21T04:30:00Z")); // ends 10:00 IST
        await tickGiveaways(fake.client, new Date("2026-12-21T04:31:00Z")); // next minute / after a restart
        const after = fake.sent.slice(sentBeforeDraw);
        expect(after.map((s) => s.chatId)).toEqual([G1, "919811111111@c.us"]);
        expect(String(after[0]!.content)).toContain("Winner(s): @919811111111");
        expect(after[0]!.options).toMatchObject({ mentions: ["919811111111@c.us"] });
        expect(String(after[1]!.content)).toContain("You won *iPhone* in Fans");
    });

    test("disabled card: no announcements, no entries", async () => {
        const fake = createFakeClient({ groups: { [G1]: { name: "Fans", participants: [] } } });
        await save("giveaway", giveaway({ id: "gw2", require_reaction: false }), false);
        await tickGiveaways(fake.client, new Date("2026-12-20T05:00:00Z"));
        expect(fake.sent).toHaveLength(0);
    });
});

describe("quiz, poll & daily challenge", () => {
    const quiz = {
        timezone: "Asia/Kolkata",
        items: [{
            id: "qz", type: "quiz", name: "Quiz", groups: [{ id: G1, name: "A" }, { id: G2, name: "B" }],
            schedule: { repeat: "daily", time: "19:00", date: "", days: [], day_of_month: 1 },
            questions: [
                { id: "q1", question: "2+2?", options: ["3", "4"], correct: 1, explanation: "" },
                { id: "q2", question: "Capital of France?", options: ["Paris", "Rome"], correct: 0, explanation: "" },
            ],
            order: "sequence", format: "poll", answer_minutes: 30, points_per_correct: 10, leaderboard_command: "!quiz",
        }],
    };
    const polls = (sent: Array<{ content: unknown; chatId: string; id: string }>) =>
        sent.filter((s) => typeof s.content === "object" && s.content && "pollName" in s.content)
            .map((s) => ({ chatId: s.chatId, id: s.id, title: (s.content as { pollName: string }).pollName }));

    /** a minute tick, with the clock at that minute (rounds are timed with Date.now()) */
    const tick = async (iso: string) => {
        vi.setSystemTime(new Date(iso));
        await tickEngagement(new Date(iso));
    };

    test("every group gets the same question each day, answers are scored once, results posted at close", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const fake = createFakeClient();
        wa.client = fake.client;
        await save("quiz_poll_challenge", quiz);

        await tick("2026-12-20T13:29:00Z"); // 18:59 IST
        expect(fake.sent).toHaveLength(0);
        await tick("2026-12-20T13:30:00Z"); // 19:00 IST
        await tick("2026-12-20T13:31:00Z");
        const day1 = polls(fake.sent);
        expect(day1.map((p) => [p.chatId, p.title])).toEqual([[G1, "🧠 2+2?"], [G2, "🧠 2+2?"]]);

        // taps on the group 1 menu: first answer counts
        await handleEngagementVote(day1[0]!.id, "919811111111@c.us", ["4"], "Asha");
        await handleEngagementVote(day1[0]!.id, "919811111111@c.us", ["3"], "Asha");
        await handleEngagementVote(day1[0]!.id, "919822222222@c.us", ["3"], "Ben");

        await tick("2026-12-20T14:00:00Z"); // 30 min later: closes
        const reveal = fake.texts().filter((t) => t.includes("*Answer:*"));
        expect(reveal[0]).toContain("Correct (1/2): @919811111111");
        expect(reveal[1]).toContain("No answers this round.");

        await tick("2026-12-21T13:30:00Z"); // next day
        const day2 = polls(fake.sent).slice(2);
        expect(day2.map((p) => [p.chatId, p.title])).toEqual([[G1, "🧠 Capital of France?"], [G2, "🧠 Capital of France?"]]);

        // leaderboard command in group 1
        const sender = webSender(fake.client);
        expect(await handleEngagementMessage(sender, { chatId: G1, senderId: "919833333333@c.us", body: "!quiz", messageId: "m1" })).toBe(true);
        expect(fake.texts().at(-1)).toContain("@919811111111 (Asha) — *10* pts");
    });

    test("card switched off: nothing posted and taps are ignored", async () => {
        const fake = createFakeClient();
        wa.client = fake.client;
        await save("quiz_poll_challenge", { ...quiz, items: [{ ...quiz.items[0]!, id: "qz2" }] }, false);
        await tickEngagement(new Date("2026-12-22T13:30:00Z"));
        expect(fake.sent).toHaveLength(0);
    });
});

describe("scheduled actions", () => {
    test("fires once at the local minute, skips opted-out numbers, respects the timezone", async () => {
        const fake = createFakeClient();
        wa.client = fake.client;
        await markOptedOut("919899999999");
        await save("scheduled_actions", {
            timezone: "America/New_York",
            gap_seconds: 1,
            items: [{
                id: "s1", name: "Morning", message: "Good morning! {{day}}", numbers: ["+91 98111 11111", "919899999999"], groups: [{ id: G1, name: "A" }],
                schedule: { repeat: "daily", time: "09:00", date: "", days: [], day_of_month: 1 },
            }],
        });
        await tickScheduledActions(fake.client, new Date("2026-12-20T13:59:00Z")); // 08:59 New York
        await tickScheduledActions(fake.client, new Date("2026-12-20T14:00:00Z")); // 09:00 New York
        await tickScheduledActions(fake.client, new Date("2026-12-20T14:01:00Z"));
        await vi.waitFor(() => expect(fake.sent.map((s) => s.chatId)).toEqual(["919811111111@c.us", G1]), { timeout: 6000 });
        expect(fake.texts()[0]).toMatch(/^Good morning! \w+day$/);
        await tickScheduledActions(fake.client, new Date("2026-12-20T14:05:00Z"));
        await new Promise((r) => setTimeout(r, 50));
        expect(fake.sent).toHaveLength(2);
    }, 15_000);
});
