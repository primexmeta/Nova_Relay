import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ChatSender } from "../../channels/types";

const ai = vi.hoisted(() => ({ result: null as null | { input: unknown }, fail: false, calls: 0 }));
vi.mock("../lib/aiCall", () => ({
    callAiTool: async () => {
        ai.calls++;
        if (ai.fail) throw new Error("provider down");
        return ai.result;
    },
}));

const { translateIncoming } = await import("./index");
const { normalizeAutoTranslationConfig } = await import("./config");

let sent: Array<{ to: string; text: string }> = [];
const sender = {
    channel: "web",
    sendText: async (to: string, text: string) => {
        sent.push({ to, text });
        return {};
    },
} as unknown as ChatSender;
const card = (config: unknown, enabled = true) => ({ enabled, channel: "web" as const, config: normalizeAutoTranslationConfig(config) });

beforeEach(() => {
    sent = [];
    ai.result = { input: { already_in_target_language: false, translated_text: "Hello" } };
    ai.fail = false;
    ai.calls = 0;
});

describe("translateIncoming", () => {
    test("sends the translation to the chat it came from", async () => {
        await translateIncoming(sender, "919800000001@c.us", "Hola", false, card({ target_language: "English" }));
        expect(sent).toEqual([{ to: "919800000001@c.us", text: "🌐 Hello" }]);
    });

    test("disabled card, wrong scope, too short: no AI call", async () => {
        await translateIncoming(sender, "919800000001@c.us", "Hola", false, card({}, false));
        await translateIncoming(sender, "919800000001@c.us", "Hola", false, card({ scope: "groups" }));
        await translateIncoming(sender, "123@g.us", "Hola", true, card({ scope: "dms" }));
        await translateIncoming(sender, "919800000001@c.us", " a ", false, card({}));
        expect(ai.calls).toBe(0);
        expect(sent).toEqual([]);
    });

    test("in a group, excluded numbers apply to the member who wrote", async () => {
        const cfg = card({ excluded_numbers: ["+91 98000 00001"] });
        await translateIncoming(sender, "120363000000000000@g.us", "Hola", true, cfg, "919800000001@c.us");
        expect(sent).toEqual([]);
        await translateIncoming(sender, "120363000000000000@g.us", "Hola", true, cfg, "919800000002@c.us");
        expect(sent).toHaveLength(1);
    });

    test("no AI / already in target language / provider error / tool answered without text: nothing sent, no throw", async () => {
        ai.result = null;
        await translateIncoming(sender, "919800000001@c.us", "Hola", false, card({}));
        ai.result = { input: { already_in_target_language: true, translated_text: "" } };
        await translateIncoming(sender, "919800000001@c.us", "Hello", false, card({}));
        ai.result = { input: { already_in_target_language: false } };
        await translateIncoming(sender, "919800000001@c.us", "Hola", false, card({}));
        ai.fail = true;
        await expect(translateIncoming(sender, "919800000001@c.us", "Hola", false, card({}))).resolves.toBeUndefined();
        expect(sent).toEqual([]);
    });
});
