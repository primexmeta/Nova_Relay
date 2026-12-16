// End to end for Automod and Hate-speech moderation: the card is saved through the same service as the
// dashboard (validation + normaliser), then a group message goes through the worker with a fake client.
// Temporary DATA_DIR; nothing is sent to WhatsApp.
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { saveAutomationCard } from "../../data/src/automation/cards";
import { getDb } from "../../../lib/db";
import { BOT, createFakeClient, groupMessage } from "../../../tests/fake-wa-client";
import { handleAutomodMessage } from "./index";
import { handleModerationMessage } from "../moderation";
import { clearIdFormCache } from "./ids";

let seq = 0;
/** a fresh group id per test: group admin lists are cached for 5 minutes */
const newGroup = () => `1203630000${String(++seq).padStart(5, "0")}@g.us`;

const lastLog = async (type: string) => {
    const { data } = await getDb().from("auto_reply_log").select("reply_text, contact_identifier").eq("reply_type", type);
    return (data as Array<{ reply_text: string; contact_identifier: string }> | null)?.at(-1);
};

const saveAutomod = async (config: Record<string, unknown>, enabled = true) => {
    const r = await saveAutomationCard("automod", config, enabled);
    expect(r.error).toBeUndefined();
};

beforeEach(() => clearIdFormCache());
afterEach(() => vi.useRealTimers());

describe("automod in groups", () => {
    test("disabled card or unselected group: nothing happens", async () => {
        const g = newGroup();
        const other = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveAutomod({ groups: [{ id: other, name: "Other" }] }, true);
        const a = groupMessage(g, "919811111111@c.us", "visit https://spam.example.com now");
        expect(await handleAutomodMessage(fake.client, a.ev)).toBe(false);
        expect(a.state.deleted).toBe(false);

        await saveAutomod({ groups: [{ id: g, name: "G" }] }, false);
        const b = groupMessage(g, "919811111111@c.us", "visit https://spam.example.com now");
        expect(await handleAutomodMessage(fake.client, b.ev)).toBe(false);
        expect(b.state.deleted).toBe(false);
        expect(fake.sent).toHaveLength(0);
    });

    test("link is deleted with a warning; allow-listed site passes", async () => {
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "Shop", participants: [{ id: BOT, admin: true }] } } });
        await saveAutomod({ groups: [{ id: g, name: "Shop" }], rules: { links: { enabled: true, action: "delete_and_warn", mode: "all", allow: ["https://www.MyShop.com/x"] } } });

        const ok = groupMessage(g, "919811111111@c.us", "our store: shop.myshop.com/sale");
        expect(await handleAutomodMessage(fake.client, ok.ev)).toBe(false);
        expect(ok.state.deleted).toBe(false);

        const bad = groupMessage(g, "919811111111@c.us", "join chat.whatsapp.com/AbCdEf now");
        expect(await handleAutomodMessage(fake.client, bad.ev)).toBe(true);
        expect(bad.state.deleted).toBe(true);
        expect(fake.sent).toHaveLength(1);
        expect(fake.sent[0]!.chatId).toBe(g);
        expect(String(fake.sent[0]!.content)).toBe("⚠️ @919811111111 links are not allowed in this group.");
        expect(fake.sent[0]!.options).toMatchObject({ mentions: ["919811111111@c.us"] });
        expect((await lastLog("automod"))?.reply_text).toMatch(/links: .* → deleted/);
    });

    test("media-only message (empty body) is checked against the media rule", async () => {
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveAutomod({ groups: [{ id: g, name: "G" }], rules: { media: { enabled: true, action: "delete", types: ["sticker"] } } });
        const sticker = groupMessage(g, "919811111111@c.us", "", { type: "sticker" });
        expect(await handleAutomodMessage(fake.client, sticker.ev)).toBe(true);
        expect(sticker.state.deleted).toBe(true);
        expect(fake.sent).toHaveLength(0); // "delete" only: no warning
        const image = groupMessage(g, "919811111111@c.us", "", { type: "image" });
        expect(await handleAutomodMessage(fake.client, image.ev)).toBe(false);
    });

    test("flood: more than 5 messages in 10 s; the window slides", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveAutomod({ groups: [{ id: g, name: "G" }], rules: { links: { enabled: false }, duplicate: { enabled: false } } });
        const t0 = new Date("2026-12-01T10:00:00Z").getTime();
        const send = async (atMs: number, i: number) => {
            vi.setSystemTime(t0 + atMs);
            const m = groupMessage(g, "919822222222@c.us", `message number ${i}`);
            return { acted: await handleAutomodMessage(fake.client, m.ev), m };
        };
        for (let i = 0; i < 5; i++) expect((await send(i * 1000, i)).acted).toBe(false);
        const sixth = await send(5000, 5);
        expect(sixth.acted).toBe(true);
        expect(sixth.m.state.deleted).toBe(true);
        // 12 s later the old messages are out of the window
        expect((await send(17_000, 6)).acted).toBe(false);
    });

    test("duplicate: same text more than 2 times in 10 minutes", async () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveAutomod({ groups: [{ id: g, name: "G" }], rules: { flood: { enabled: false } } });
        const t0 = new Date("2026-12-01T10:00:00Z").getTime();
        const results: boolean[] = [];
        for (const min of [0, 4, 8, 19]) {
            vi.setSystemTime(t0 + min * 60_000);
            results.push(await handleAutomodMessage(fake.client, groupMessage(g, "919833333333@c.us", "Buy my course today").ev));
        }
        // 3rd within 10 min is blocked; at minute 19 only the minute-8 and 19 copies are in the window
        expect(results).toEqual([false, false, true, false]);
    });

    test("admins are exempt, also when the admin list uses @lid ids", async () => {
        const g = newGroup();
        const fake = createFakeClient({
            groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }, { id: "55501@lid", admin: true }] } },
            lid: { "919844444444@c.us": "55501@lid" },
        });
        await saveAutomod({ groups: [{ id: g, name: "G" }] });
        const m = groupMessage(g, "919844444444@c.us", "https://spam.example.com");
        expect(await handleAutomodMessage(fake.client, m.ev)).toBe(false);
        expect(m.state.deleted).toBe(false);
    });

    test("whitelisted phone matches a member who writes from an @lid id", async () => {
        const g = newGroup();
        const fake = createFakeClient({
            groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } },
            lid: { "919855555555@c.us": "55502@lid" },
        });
        await saveAutomod({ groups: [{ id: g, name: "G" }], whitelist: ["+91 98555 55555"] });
        expect(await handleAutomodMessage(fake.client, groupMessage(g, "55502@lid", "https://partner.example.com").ev)).toBe(false);
        expect(await handleAutomodMessage(fake.client, groupMessage(g, "55503@lid", "https://partner.example.com").ev)).toBe(true);
    });

    test("bot is admin through its @lid id: removal after strikes works", async () => {
        const g = newGroup();
        const fake = createFakeClient({
            groups: { [g]: { name: "G", participants: [{ id: "77700@lid", admin: true }, { id: "55504@lid" }] } },
            lid: { [BOT]: "77700@lid" },
        });
        await saveAutomod({ groups: [{ id: g, name: "G" }], strikes: { enabled: true, limit: 1, remove_member: true } });
        const m = groupMessage(g, "55504@lid", "https://spam.example.com");
        expect(await handleAutomodMessage(fake.client, m.ev)).toBe(true);
        expect(fake.removed).toEqual([{ chatId: g, ids: ["55504@lid"] }]);
        expect((await lastLog("automod"))?.reply_text).toMatch(/deleted · member removed/);
    });

    test("bot not an admin: no crash, no removal, the log says why", async () => {
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT }, { id: "919866666666@c.us" }] } } });
        await saveAutomod({ groups: [{ id: g, name: "G" }], strikes: { enabled: true, limit: 1, remove_member: true } });
        const m = groupMessage(g, "919866666666@c.us", "https://spam.example.com");
        expect(await handleAutomodMessage(fake.client, m.ev)).toBe(true);
        expect(fake.removed).toEqual([]);
        // only the warning, no "was removed" message
        expect(fake.texts()).toEqual(["⚠️ @919866666666 links are not allowed in this group."]);
        const log = await lastLog("automod");
        expect(log?.reply_text).toContain("not deleted (the linked number is not a group admin)");
        expect(log?.reply_text).toContain("could not remove member");
    });

    test("unknown group (getChatById fails) does not crash", async () => {
        const g = newGroup();
        const fake = createFakeClient();
        await saveAutomod({ groups: [] });
        const m = groupMessage(g, "919877777777@c.us", "https://spam.example.com");
        expect(await handleAutomodMessage(fake.client, m.ev)).toBe(true);
        expect(m.state.deleted).toBe(true);
    });
});

describe("hate speech & violence prevention", () => {
    const saveMod = async (config: Record<string, unknown>, enabled = true) => {
        const r = await saveAutomationCard("hate_speech_prevention", config, enabled);
        expect(r.error).toBeUndefined();
    };

    test("blocked word (smart match) is deleted and warned; disabled does nothing", async () => {
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveMod({ groups: [{ id: g, name: "G" }], words: ["Idiot"] }, false);
        expect(await handleModerationMessage(fake.client, groupMessage(g, "919811111111@c.us", "you 1d10t").ev)).toBe(false);

        await saveMod({ groups: [{ id: g, name: "G" }], words: ["Idiot"] });
        const m = groupMessage(g, "919811111111@c.us", "you 1d10t");
        expect(await handleModerationMessage(fake.client, m.ev)).toBe(true);
        expect(m.state.deleted).toBe(true);
        expect(fake.texts()[0]).toBe("⚠️ @919811111111 your message was removed because it breaks the group rules.");
        expect(await handleModerationMessage(fake.client, groupMessage(g, "919811111111@c.us", "good morning").ev)).toBe(false);
    });

    test("AI detection on with no AI key: messages pass, nothing crashes", async () => {
        const g = newGroup();
        const fake = createFakeClient({ groups: { [g]: { name: "G", participants: [{ id: BOT, admin: true }] } } });
        await saveMod({ groups: [{ id: g, name: "G" }], words: [], ai: { enabled: true, categories: ["hate"] } });
        const m = groupMessage(g, "919811111111@c.us", "some message the AI would check");
        expect(await handleModerationMessage(fake.client, m.ev)).toBe(false);
        expect(m.state.deleted).toBe(false);
        expect(fake.sent).toHaveLength(0);
    });

    test("admin exempt via @lid; bot without admin rights is reported", async () => {
        const g = newGroup();
        const fake = createFakeClient({
            groups: { [g]: { name: "G", participants: [{ id: BOT }, { id: "55510@lid", admin: true }] } },
            lid: { "919812121212@c.us": "55510@lid" },
        });
        await saveMod({ groups: [{ id: g, name: "G" }], words: ["idiot"], action: "delete" });
        expect(await handleModerationMessage(fake.client, groupMessage(g, "919812121212@c.us", "idiot").ev)).toBe(false);
        expect(await handleModerationMessage(fake.client, groupMessage(g, "919813131313@c.us", "idiot").ev)).toBe(true);
        expect((await lastLog("moderation"))?.reply_text).toContain("not deleted (the linked number is not a group admin)");
    });
});
