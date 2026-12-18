// Templates with a message type, and votes on campaign polls, against a throwaway SQLite database.
import { describe, expect, test } from "vitest";
import { getDb } from "../../lib/db";
import { createTemplate, getTemplate, listTemplates, updateTemplate } from "../../server/data/src/templates/templates";
import type { ServiceResult } from "../../server/config/src/apiResult";
import { getCampaignPollResults, recordCampaignPollVote } from "../../server/data/src/campaigns/pollVotes";

const problem = (r: ServiceResult<unknown>) => (r.error !== undefined ? r.message : null);

const POLL = { question: "Which flavour?", options: ["Mango", "Pistachio", "Chocolate"], allow_multiple: false };

describe("templates with a message type", () => {
    test("plain templates stay text with no payload", async () => {
        const r = await createTemplate({ name: "Hi", message_body: "Hello" });
        expect(r.data).toMatchObject({ message_type: "text", payload: null });
    });

    test("a poll template is checked, stored and read back; media is dropped", async () => {
        const bad = await createTemplate({ name: "P", message_type: "poll", payload: { question: "Q", options: ["only one"] } });
        expect(bad.error).toBe("invalid_input");

        const r = await createTemplate({ name: "Flavour poll", message_body: "Hi {{name}}", media_url: "/files/x.png", message_type: "poll", payload: POLL });
        expect(r.error).toBeUndefined();
        expect(r.data).toMatchObject({ message_type: "poll", payload: POLL, media_url: null });
        const again = await getTemplate(r.data!.id);
        expect(again.data?.payload).toEqual(POLL);
        expect((await listTemplates()).data?.find((t) => t.id === r.data!.id)?.message_type).toBe("poll");
    });

    test("unknown type is refused", async () => {
        expect(problem(await createTemplate({ name: "X", message_type: "sticker" }))).toMatch(/message_type must be one of/);
    });

    test("updates: payload alone is checked against the current type; switching type needs its own payload; media only on text", async () => {
        const { data } = await createTemplate({ name: "Card", message_type: "contact", payload: { name: "Orders", phone: "919800000001" } });
        const id = data!.id;
        expect((await updateTemplate(id, { payload: { name: "Orders", phone: "12" } })).error).toBe("invalid_input");
        expect((await updateTemplate(id, { payload: { name: "Sales", phone: "+91 98000 00002" } })).data?.payload).toMatchObject({ name: "Sales", phone: "919800000002" });
        expect((await updateTemplate(id, { media_url: "/files/a.png" })).data?.media_url).toBeNull();
        expect(problem(await updateTemplate(id, { message_type: "poll" }))).toMatch(/needs a payload/);
        const text = await updateTemplate(id, { message_type: "text", message_body: "Plain now" });
        expect(text.data).toMatchObject({ message_type: "text", payload: null });
        expect((await updateTemplate(id, { media_url: "/files/a.png" })).data?.media_url).toBe("/files/a.png");
    });
});

describe("campaign poll votes", () => {
    const seed = async (tag: string) => {
        const db = getDb();
        const { data: t } = await createTemplate({ name: `Poll ${tag}`, message_type: "poll", payload: POLL });
        const { data: a } = await db.from("whatsapp_audiences").insert({ name: `Aud ${tag}` }).select().single();
        const audienceId = (a as { id: string }).id;
        const { data: c } = await db.from("whatsapp_audience_contacts").insert({ audience_id: audienceId, phone_number: "+919800000001" }).select().single();
        const { data: k } = await db.from("whatsapp_campaigns").insert({ name: `Camp ${tag}`, audience_id: audienceId, template_id: t!.id }).select().single();
        const campaignId = (k as { id: string }).id;
        await db.from("whatsapp_sending_log").insert({ campaign_id: campaignId, contact_id: (c as { id: string }).id, status: "sent", message_id: `msg-${tag}` });
        return campaignId;
    };

    test("votes on a campaign's poll are counted; a changed vote replaces the old one; a taken-back vote stops counting", async () => {
        const campaignId = await seed("a");
        expect(await recordCampaignPollVote("msg-a", "919800000001@c.us", "919800000001@c.us", ["Mango"])).toBe(true);
        expect(await recordCampaignPollVote("msg-a", "919800000002@c.us", "919800000002@c.us", ["Chocolate"])).toBe(true);
        expect(await recordCampaignPollVote("msg-a", "919800000001@c.us", "919800000001@c.us", ["Chocolate"])).toBe(true);
        let r = await getCampaignPollResults(campaignId);
        expect(r?.question).toBe("Which flavour?");
        expect(r?.options).toEqual([
            { name: "Mango", votes: 0 },
            { name: "Pistachio", votes: 0 },
            { name: "Chocolate", votes: 2 },
        ]);
        expect(r?.voters).toBe(2);

        await recordCampaignPollVote("msg-a", "919800000002@c.us", "919800000002@c.us", []);
        r = await getCampaignPollResults(campaignId);
        expect(r?.voters).toBe(1);
        expect(r?.recent.map((v) => v.voter)).toEqual(["919800000001@c.us"]);
    });

    test("a vote on any other poll (an FAQ menu) is not a campaign's", async () => {
        expect(await recordCampaignPollVote("not-a-campaign-message", "x@c.us", "x@c.us", ["A"])).toBe(false);
    });

    test("a campaign that did not send a poll has no results", async () => {
        const db = getDb();
        const { data: t } = await createTemplate({ name: "plain", message_body: "hi" });
        const { data: k } = await db.from("whatsapp_campaigns").insert({ name: "Plain", template_id: t!.id }).select().single();
        expect(await getCampaignPollResults((k as { id: string }).id)).toBeNull();
    });
});
