// Template message types: checking payloads, contact vCards, placeholders, map links, and the parts a template sends.
import { describe, expect, test, vi } from "vitest";
import { Location, Poll, ScheduledEvent } from "whatsapp-web.js";
import { contactVCard, coordsFromText, fillPayload, normalizeTemplatePayload, templateSummary, type PollPayload } from "../../lib/templates/message-types";

vi.mock("../../server/config", async (orig) => ({
    ...(await orig<object>()),
    mediaFromUrl: async (url: string) => ({ mimetype: "image/png", data: "", filename: url }),
}));
const { templateParts } = await import("../../server/helpers/src/templateMessage");

const err = (r: ReturnType<typeof normalizeTemplatePayload>) => ("error" in r ? r.error : null);
const ok = (r: ReturnType<typeof normalizeTemplatePayload>) => ("payload" in r ? r.payload : null);

describe("normalizeTemplatePayload", () => {
    test("text has no payload", () => {
        expect(ok(normalizeTemplatePayload("text", { anything: 1 }))).toBeNull();
    });

    test("poll: cleans options and checks the limits", () => {
        expect(ok(normalizeTemplatePayload("poll", { question: " Flavour? ", options: [" Mango ", "", "Pistachio"], allow_multiple: true }))).toEqual({
            question: "Flavour?",
            options: ["Mango", "Pistachio"],
            allow_multiple: true,
        });
        expect(err(normalizeTemplatePayload("poll", { question: "", options: ["a", "b"] }))).toMatch(/question/);
        expect(err(normalizeTemplatePayload("poll", { question: "q", options: ["a"] }))).toMatch(/at least 2/);
        expect(err(normalizeTemplatePayload("poll", { question: "q", options: Array.from({ length: 13 }, (_, i) => `o${i}`) }))).toMatch(/at most 12/);
        expect(err(normalizeTemplatePayload("poll", { question: "q", options: ["Yes", "yes"] }))).toMatch(/different/);
        expect(err(normalizeTemplatePayload("poll", { question: "q", options: ["a", "x".repeat(101)] }))).toMatch(/100 characters/);
        expect(err(normalizeTemplatePayload("poll", null))).toMatch(/needs a payload/);
        expect(ok(normalizeTemplatePayload("poll", '{"question":"q","options":["a","b"]}'))).toMatchObject({ options: ["a", "b"] });
        expect(err(normalizeTemplatePayload("poll", "{oops"))).toMatch(/JSON/);
    });

    test("event: start required, end after start, call type", () => {
        const e = ok(normalizeTemplatePayload("event", { name: "Tasting", start: "2027-01-10T10:00:00Z", end: "2027-01-10T12:00:00Z", call: "video", location: "Shop" }));
        expect(e).toEqual({ name: "Tasting", start: "2027-01-10T10:00:00.000Z", end: "2027-01-10T12:00:00.000Z", description: null, location: "Shop", call: "video" });
        expect(err(normalizeTemplatePayload("event", { name: "Tasting" }))).toMatch(/start/);
        expect(err(normalizeTemplatePayload("event", { name: "T", start: "2027-01-10T10:00:00Z", end: "2027-01-10T09:00:00Z" }))).toMatch(/end after/);
        expect(ok(normalizeTemplatePayload("event", { name: "T", start: "2027-01-10T10:00:00Z", call: "fax" }))).toMatchObject({ call: "none", end: null });
    });

    test("location: numbers in range, optional http link", () => {
        expect(ok(normalizeTemplatePayload("location", { latitude: "12.97", longitude: 77.59, name: "Shop" }))).toEqual({ latitude: 12.97, longitude: 77.59, name: "Shop", address: null, url: null });
        expect(err(normalizeTemplatePayload("location", { latitude: "", longitude: 1 }))).toMatch(/Latitude/);
        expect(err(normalizeTemplatePayload("location", { latitude: 91, longitude: 1 }))).toMatch(/Latitude/);
        expect(err(normalizeTemplatePayload("location", { latitude: 1, longitude: 200 }))).toMatch(/Longitude/);
        expect(err(normalizeTemplatePayload("location", { latitude: 1, longitude: 2, url: "javascript:alert(1)" }))).toMatch(/http/);
    });

    test("contact: name and a phone number with country code", () => {
        expect(ok(normalizeTemplatePayload("contact", { name: "Orders", phone: "+91 98000-00001", email: "a@b.co" }))).toEqual({ name: "Orders", phone: "919800000001", company: null, email: "a@b.co" });
        expect(err(normalizeTemplatePayload("contact", { name: "Orders", phone: "123" }))).toMatch(/phone/);
        expect(err(normalizeTemplatePayload("contact", { name: "Orders", phone: "919800000001", email: "nope" }))).toMatch(/email/);
    });
});

test("vCard escapes separators and lets WhatsApp open a chat", () => {
    const v = contactVCard({ name: "Bloom; Bakery", phone: "919800000001", company: "Bloom, Inc", email: null });
    expect(v).toContain("FN:Bloom\\; Bakery");
    expect(v).toContain("ORG:Bloom\\, Inc");
    expect(v).toContain("TEL;type=CELL;type=VOICE;waid=919800000001:+919800000001");
    expect(v.startsWith("BEGIN:VCARD") && v.endsWith("END:VCARD")).toBe(true);
});

test("placeholders fill the poll question but not its options", () => {
    const p: PollPayload = { question: "Hi {{name}}, which one?", options: ["{{name}}'s pick", "Other"], allow_multiple: false };
    expect(fillPayload("poll", p, (s) => s.replace("{{name}}", "Maya"))).toEqual({ ...p, question: "Hi Maya, which one?" });
});

test("summaries for the templates list", () => {
    expect(templateSummary("poll", { question: "Q?", options: ["a", "b", "c"] }, null)).toBe("Q? (3 options)");
    expect(templateSummary("contact", { name: "Orders", phone: "9198" }, null)).toBe("Orders · +9198");
    expect(templateSummary("text", null, "Hello")).toBe("Hello");
});

test("map links and typed coordinates", () => {
    expect(coordsFromText("https://www.google.com/maps/place/X/@12.9716,77.5946,17z")).toEqual({ latitude: "12.9716", longitude: "77.5946" });
    expect(coordsFromText("https://maps.apple.com/?ll=-33.86,151.21&q=Sydney")).toEqual({ latitude: "-33.86", longitude: "151.21" });
    expect(coordsFromText("12.5, -7.25")).toEqual({ latitude: "12.5", longitude: "-7.25" });
    expect(coordsFromText("100%")).toBeNull();
    expect(coordsFromText("95, 10")).toBeNull();
});

describe("templateParts", () => {
    const fill = (s: string) => s.replace("{{name}}", "Maya");

    test("text, with and without media", async () => {
        expect(await templateParts({ message_body: "Hi {{name}}", media_url: null }, fill)).toMatchObject([{ content: "Hi Maya", text: "Hi Maya" }]);
        const [m] = await templateParts({ message_body: "Look {{name}}", media_url: "/files/x.png" }, fill);
        expect(m.options.caption).toBe("Look Maya");
    });

    test("poll: the body first, then the poll", async () => {
        const parts = await templateParts(
            { message_body: "Hi {{name}}", media_url: "/files/ignored.png", message_type: "poll", payload: { question: "Which, {{name}}?", options: ["A", "B"], allow_multiple: true } },
            fill,
        );
        expect(parts.map((p) => p.text)).toEqual(["Hi Maya", "Which, Maya?"]);
        const poll = parts[1].content as Poll;
        expect(poll).toBeInstanceOf(Poll);
        expect(poll.pollOptions.map((o) => o.name)).toEqual(["A", "B"]);
        expect(poll.options.allowMultipleAnswers).toBe(true);
    });

    test("event, location and contact card without a body send only the item", async () => {
        const [event] = await templateParts({ message_body: null, media_url: null, message_type: "event", payload: { name: "Tasting", start: "2027-01-10T10:00:00.000Z", end: null, description: null, location: "Shop", call: "voice" } });
        expect(event.content).toBeInstanceOf(ScheduledEvent);
        expect((event.content as ScheduledEvent).startTimeTs).toBe(Date.parse("2027-01-10T10:00:00.000Z") / 1000);

        const [loc] = await templateParts({ message_body: "", media_url: null, message_type: "location", payload: { latitude: 1.5, longitude: 2.5, name: "Shop", address: null, url: null } });
        expect(loc.content).toBeInstanceOf(Location);

        const [card] = await templateParts({ message_body: null, media_url: null, message_type: "contact", payload: { name: "Orders", phone: "919800000001", company: null, email: null } });
        expect(String(card.content)).toContain("BEGIN:VCARD");
        expect(card.options.parseVCards).toBe(true);
    });

    test("a poll template without its details is an error, not an empty send", async () => {
        await expect(templateParts({ message_body: "Hi", media_url: null, message_type: "poll", payload: null })).rejects.toThrow(/no poll details/);
    });
});
