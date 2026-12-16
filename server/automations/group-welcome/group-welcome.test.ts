// Group welcome + Invite Tracker join/leave handling, saved through the dashboard's service and run
// with a fake client. Temporary DATA_DIR; nothing is sent to WhatsApp.
import { beforeEach, describe, expect, test } from "vitest";
import type { GroupNotification } from "whatsapp-web.js";
import { saveAutomationCard } from "../../data/src/automation/cards";
import { BOT, createFakeClient } from "../../../tests/fake-wa-client";
import { clearIdFormCache } from "../automod/ids";
import { handleGroupWelcome, renderWelcome } from "./index";
import { getGroupRows, handleInviteCommand, handleInviteJoin, handleInviteLeave, tickInviteTracker } from "../invite-tracker";

const G = "120363111111111111@g.us";
const OTHER = "120363222222222222@g.us";

const notification = (type: string, chatId: string, author: string | undefined, recipientIds: string[]) =>
    ({ type, chatId, author, recipientIds }) as unknown as GroupNotification;

const save = async (key: string, config: Record<string, unknown>, enabled = true) => {
    const r = await saveAutomationCard(key, config, enabled);
    expect(r.error).toBeUndefined();
};

beforeEach(() => clearIdFormCache());

describe("group welcome", () => {
    test("placeholders, with or without spaces; unknown ones are blanked", () => {
        expect(renderWelcome("Hi {{member}} in {{ group }}{{x}}", { member: "@1", group: "G" })).toBe("Hi @1 in G");
    });

    test("welcomes each new member with a mention, only in chosen groups", async () => {
        const fake = createFakeClient({ groups: { [G]: { name: "Fans", participants: [] }, [OTHER]: { name: "Other", participants: [] } } });
        await save("group_welcome", { groups: [{ id: G, name: "Fans" }], welcome_message: "Welcome {{member}} to {{group}}!" });
        await handleGroupWelcome(fake.client, notification("invite", G, undefined, ["919811111111@c.us"]));
        await handleGroupWelcome(fake.client, notification("add", OTHER, "919800000001@c.us", ["919822222222@c.us"]));
        expect(fake.sent.map((s) => [s.chatId, s.content, s.options?.mentions])).toEqual([
            [G, "Welcome @919811111111 to Fans!", ["919811111111@c.us"]],
        ]);
    });

    test("disabled: nothing", async () => {
        const fake = createFakeClient({ groups: { [G]: { name: "Fans", participants: [] } } });
        await save("group_welcome", { groups: [], welcome_message: "Hi {{member}}" }, false);
        await handleGroupWelcome(fake.client, notification("add", G, "919800000001@c.us", ["919811111111@c.us"]));
        expect(fake.sent).toHaveLength(0);
    });

    test("the linked number itself and excluded numbers are skipped, also in their @lid form", async () => {
        const fake = createFakeClient({
            groups: { [G]: { name: "Fans", participants: [] } },
            lid: { [BOT]: "70000@lid", "919833333333@c.us": "70001@lid" },
        });
        await save("group_welcome", { groups: [], welcome_message: "Hi {{member}}", excluded_numbers: ["+91 98333 33333"] });
        await handleGroupWelcome(fake.client, notification("add", G, "919800000001@c.us", ["70000@lid", "70001@lid", BOT, "70002@lid"]));
        expect(fake.texts()).toEqual(["Hi @70002"]);
    });

    test("an unknown group does not crash; the name falls back", async () => {
        const fake = createFakeClient();
        await save("group_welcome", { groups: [], welcome_message: "Hi {{member}} in {{group}}" });
        await handleGroupWelcome(fake.client, notification("invite", "120363999@g.us", undefined, ["919811111111@c.us"]));
        expect(fake.texts()).toEqual(["Hi @919811111111 in the group"]);
    });
});

describe("invite tracker", () => {
    const INVITER = "919800000001@c.us";

    test("adds are counted, link joins and bot adds are not, leaves subtract, milestones announce", async () => {
        const fake = createFakeClient({ groups: { [G]: { name: "Fans", participants: [] } }, lid: { [BOT]: "70000@lid" } });
        await save("invite_tracker", {
            groups: [{ id: G, name: "Fans" }],
            thank_inviter: { enabled: true, message: "Thanks {{inviter}} +{{added}} = {{total}}" },
            milestones: { enabled: true, counts: [2], message: "{{inviter}} reached {{total}} in {{group}}" },
        });
        await handleInviteJoin(fake.client, notification("add", G, INVITER, ["919811111111@c.us"]));
        await handleInviteJoin(fake.client, notification("invite", G, undefined, ["919822222222@c.us"])); // link join
        await handleInviteJoin(fake.client, notification("add", G, "70000@lid", ["919833333333@c.us"])); // the bot (as @lid) added
        await handleInviteJoin(fake.client, notification("add", G, INVITER, ["919844444444@c.us", "919844444444@c.us"]));
        expect(await getGroupRows(G)).toEqual([{ id: INVITER, name: "Name 919800000001", count: 2 }]);
        expect(fake.texts()).toEqual([
            "Thanks @919800000001 +1 = 1",
            "Thanks @919800000001 +1 = 2",
            "@919800000001 reached 2 in Fans",
        ]);

        await handleInviteLeave(notification("leave", G, undefined, ["919811111111@c.us"]));
        expect((await getGroupRows(G))[0]!.count).toBe(1);
        // leaving twice does not subtract twice
        await handleInviteLeave(notification("leave", G, undefined, ["919811111111@c.us"]));
        expect((await getGroupRows(G))[0]!.count).toBe(1);

        expect(await handleInviteCommand(fake.client, G, "919811111111@c.us", "!MyInvites")).toBe(true);
        expect(fake.texts().at(-1)).toContain("you haven't added anyone yet");
        expect(await handleInviteCommand(fake.client, G, INVITER, "!invites")).toBe(true);
        expect(fake.texts().at(-1)).toContain("🥇 @919800000001 (Name 919800000001) — *1*");
        expect(await handleInviteCommand(fake.client, OTHER, INVITER, "!invites")).toBe(false); // not a tracked group
    });

    test("weekly leaderboard is posted once, at the configured day and time in its timezone", async () => {
        const fake = createFakeClient({ groups: { [G]: { name: "Fans", participants: [] } } });
        await save("invite_tracker", {
            groups: [{ id: G, name: "Fans" }],
            auto_post: { enabled: true, day: "sun", time: "20:00", timezone: "Asia/Kolkata" },
        });
        const before = fake.sent.length;
        await tickInviteTracker(fake.client, new Date("2026-12-20T14:29:00Z")); // Sun 19:59 IST
        expect(fake.sent.length).toBe(before);
        await tickInviteTracker(fake.client, new Date("2026-12-20T14:30:00Z")); // Sun 20:00 IST
        await tickInviteTracker(fake.client, new Date("2026-12-20T14:31:00Z")); // same slot again
        expect(fake.sent.length).toBe(before + 1);
        expect(String(fake.sent.at(-1)!.content)).toContain("Top inviters — Fans");
        await tickInviteTracker(fake.client, new Date("2026-12-21T14:30:00Z")); // Monday
        expect(fake.sent.length).toBe(before + 1);
    });
});
