import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { mediaKindOf, mediaPayload, menuPayload, numberedMenuText, textPayload, LIST_MAX } from "./api";
import { normalizeMetaConfig, isMetaConfigValid } from "./config";
import { makeDeduper, parseMetaWebhook, verifySignature } from "./webhook";
import { chatIdOf, digitsOf } from "../types";

describe("chat ids", () => {
    test("Meta wa_id ↔ whatsapp-web.js chat id", () => {
        expect(chatIdOf("919876543210")).toBe("919876543210@c.us");
        expect(chatIdOf("+91 98765 43210")).toBe("919876543210@c.us");
        expect(chatIdOf("abc@g.us")).toBe("abc@g.us");
        expect(digitsOf("919876543210@c.us")).toBe("919876543210");
    });
});

describe("config", () => {
    test("normalises and validates", () => {
        const c = normalizeMetaConfig({ phone_number_id: " 123 456 ", access_token: " tok ", graph_version: "nope" });
        expect(c.phone_number_id).toBe("123456");
        expect(c.access_token).toBe("tok");
        expect(c.graph_version).toBe("v22.0");
        expect(isMetaConfigValid(c)).toBe(true);
        expect(isMetaConfigValid(normalizeMetaConfig({}))).toBe(false);
    });
});

describe("payloads", () => {
    test("text with reply context", () => {
        expect(textPayload("91", "hi", "wamid.1")).toEqual({ to: "91", type: "text", text: { preview_url: false, body: "hi" }, context: { message_id: "wamid.1" } });
    });
    test("media kind from url", () => {
        expect(mediaKindOf("https://x.com/a.PNG?x=1")).toBe("image");
        expect(mediaKindOf("https://x.com/a.mp4")).toBe("video");
        expect(mediaKindOf("https://x.com/a.mp3")).toBe("audio");
        expect(mediaKindOf("https://x.com/a.pdf")).toBe("document");
        expect(mediaPayload("91", "https://x.com/files/menu%20card.pdf", "Menu")).toEqual({
            to: "91", type: "document", document: { link: "https://x.com/files/menu%20card.pdf", caption: "Menu", filename: "menu card.pdf" },
        });
    });
    test("≤3 options → reply buttons, ids are option indexes", () => {
        const p = menuPayload("91", "Pick", ["Timings?", "Where are you located exactly today", "✅ That's all"]) as any;
        expect(p.interactive.type).toBe("button");
        const buttons = p.interactive.action.buttons;
        expect(buttons.map((b: any) => b.reply.id)).toEqual(["0", "1", "2"]);
        expect(buttons[1].reply.title.length).toBeLessThanOrEqual(20);
    });
    test("4–10 options → list with shortened titles + full description", () => {
        const labels = Array.from({ length: 6 }, (_, i) => `Question number ${i + 1} that is quite long indeed`);
        const p = menuPayload("91", "Choose a question", labels) as any;
        expect(p.interactive.type).toBe("list");
        const rows = p.interactive.action.sections[0].rows;
        expect(rows).toHaveLength(6);
        expect(rows[0].id).toBe("0");
        expect(rows[0].title.length).toBeLessThanOrEqual(24);
        expect(rows[0].description).toBe(labels[0]);
    });
    test("more than LIST_MAX options → null (text fallback)", () => {
        const labels = Array.from({ length: LIST_MAX + 1 }, (_, i) => `o${i}`);
        expect(menuPayload("91", "t", labels)).toBeNull();
        expect(numberedMenuText("Title", ["a", "b"])).toContain("2️⃣ b");
    });
});

describe("webhook parsing", () => {
    const envelope = (value: Record<string, unknown>) => ({
        object: "whatsapp_business_account",
        entry: [{ id: "WABA", changes: [{ field: "messages", value: { messaging_product: "whatsapp", metadata: { phone_number_id: "111" }, ...value } }] }],
    });

    test("text message with profile name", () => {
        const p = parseMetaWebhook(envelope({
            contacts: [{ wa_id: "919876543210", profile: { name: "Rahul" } }],
            messages: [{ id: "wamid.1", from: "919876543210", timestamp: "1700000000", type: "text", text: { body: "hi" } }],
        }));
        expect(p.phoneNumberId).toBe("111");
        expect(p.messages).toEqual([{ kind: "text", id: "wamid.1", chatId: "919876543210@c.us", name: "Rahul", text: "hi", timestamp: 1700000000 }]);
    });
    test("list reply carries the menu message id and row id", () => {
        const p = parseMetaWebhook(envelope({
            messages: [{
                id: "wamid.2", from: "91", timestamp: "1", type: "interactive", context: { from: "111", id: "wamid.menu" },
                interactive: { type: "list_reply", list_reply: { id: "2", title: "Where are you…" } },
            }],
        }));
        expect(p.messages[0]).toMatchObject({ kind: "menu_reply", menuMessageId: "wamid.menu", rowId: "2", title: "Where are you…" });
    });
    test("button reply, media caption, statuses and unknown types", () => {
        const p = parseMetaWebhook(envelope({
            messages: [
                { id: "a", from: "91", timestamp: "1", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "0", title: "Yes" } } },
                { id: "b", from: "91", timestamp: "1", type: "image", image: { id: "m", caption: "look" } },
                { id: "c", from: "91", timestamp: "1", type: "location", location: {} },
            ],
            statuses: [{ id: "s", status: "read", recipient_id: "91", timestamp: "2" }],
        }));
        expect(p.messages.map((m) => m.kind)).toEqual(["menu_reply", "media", "other"]);
        expect(p.messages[1]).toMatchObject({ mediaType: "image", caption: "look" });
        expect(p.statuses).toEqual([{ id: "s", recipient: "91", status: "read", timestamp: 2 }]);
    });
    test("ignores other objects / fields", () => {
        expect(parseMetaWebhook({ object: "page", entry: [] }).messages).toHaveLength(0);
        expect(parseMetaWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ field: "message_template_status_update", value: {} }] }] }).messages).toHaveLength(0);
        expect(parseMetaWebhook(null).messages).toHaveLength(0);
    });
});

describe("signature + dedupe", () => {
    test("verifies X-Hub-Signature-256", () => {
        const body = '{"a":1}';
        const sig = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
        expect(verifySignature("secret", body, sig)).toBe(true);
        expect(verifySignature("secret", body, "sha256=00")).toBe(false);
        expect(verifySignature("secret", body, undefined)).toBe(false);
        expect(verifySignature("", body, undefined)).toBe(true); // no secret saved → not enforced
    });
    test("deduper remembers ids and evicts the oldest", () => {
        const isNew = makeDeduper(2);
        expect(isNew("a")).toBe(true);
        expect(isNew("a")).toBe(false);
        expect(isNew("b")).toBe(true);
        expect(isNew("c")).toBe(true); // evicts "a"
        expect(isNew("a")).toBe(true);
    });
});
