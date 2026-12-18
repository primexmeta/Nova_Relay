// The per-chat bot switch (ai_chat_settings) and the registry that tells a bot's own sends from a person's reply.
import { beforeEach, describe, expect, test } from "vitest";
import { chatAiBlock, getChatAi, getChatAiMany, pauseChatAi, phoneKey, setChatAi } from "../../server/data/src/chatAi/chatAi";
import { automatedSend, noteAutomatedId, noteAutomatedText, resetAutomatedSends, wasAutomatedSend } from "../../server/config/src/automatedSends";

let n = 0;
const phone = () => `9177${String(1_000_000 + ++n).padStart(8, "0")}`;

describe("phoneKey", () => {
    test("chat ids and formatted numbers become digits; groups, @lid and short values do not", () => {
        expect(phoneKey("919800000001@c.us")).toBe("919800000001");
        expect(phoneKey("+91 98000-00001")).toBe("919800000001");
        expect(phoneKey("12345@g.us")).toBeNull();
        expect(phoneKey("1234567890@lid")).toBeNull();
        expect(phoneKey("123")).toBeNull();
        expect(phoneKey(null)).toBeNull();
    });
});

describe("chat AI switch", () => {
    test("a chat with no row is on", async () => {
        const p = phone();
        expect((await getChatAi(p))?.state).toBe("on");
        expect(await chatAiBlock(p)).toBeNull();
    });

    test("off and back on; a chat id and the bare number are the same chat", async () => {
        const p = phone();
        expect((await setChatAi(`${p}@c.us`, false))?.state).toBe("off");
        expect(await chatAiBlock(p)).toBe("off");
        expect((await setChatAi(p, true))?.state).toBe("on");
        expect(await chatAiBlock(`${p}@c.us`)).toBeNull();
    });

    test("pause: blocks until it ends; turning on ends it early", async () => {
        const p = phone();
        const paused = await pauseChatAi(p, 2, "You replied in this chat");
        expect(paused?.state).toBe("paused");
        expect(paused?.pause_reason).toBe("You replied in this chat");
        expect(await chatAiBlock(p)).toBe("paused");
        await setChatAi(p, true);
        expect(await chatAiBlock(p)).toBeNull();
    });

    test("a shorter pause never cuts a longer one; 0 hours does nothing; an off chat stays off", async () => {
        const p = phone();
        const long = await pauseChatAi(p, 10, "first");
        const again = await pauseChatAi(p, 1, "second");
        expect(again?.paused_until).toBe(long?.paused_until);

        const q = phone();
        expect(await pauseChatAi(q, 0, "x")).toBeNull();
        expect(await chatAiBlock(q)).toBeNull();

        const r = phone();
        await setChatAi(r, false);
        expect((await pauseChatAi(r, 5, "x"))?.state).toBe("off");
    });

    test("many at once: unknown numbers are on", async () => {
        const [a, b, c] = [phone(), phone(), phone()];
        await setChatAi(a, false);
        await pauseChatAi(b, 1, "x");
        const m = await getChatAiMany([a, `${b}@c.us`, c, "group@g.us"]);
        expect([m.get(a)?.state, m.get(b)?.state, m.get(c)?.state]).toEqual(["off", "paused", "on"]);
        expect(m.size).toBe(3);
    });

    test("groups cannot be switched", async () => {
        expect(await setChatAi("120363000000000000@g.us", false)).toBeNull();
    });
});

describe("automated sends", () => {
    beforeEach(() => resetAutomatedSends());

    test("a noted text matches once, ignoring spacing; a person repeating it later counts as a person", () => {
        noteAutomatedText("Hello  there\n");
        expect(wasAutomatedSend("x1", "Hello there")).toBe(true);
        expect(wasAutomatedSend("x2", "Hello there")).toBe(false);
    });

    test("a noted id matches", () => {
        noteAutomatedId("true_91@c.us_ABC");
        expect(wasAutomatedSend("true_91@c.us_ABC", "anything")).toBe(true);
        expect(wasAutomatedSend("other", "anything")).toBe(false);
    });

    test("automatedSend notes the text before sending and the id after", async () => {
        let seenDuringSend = false;
        const msg = await automatedSend("Your order is ready", async () => {
            seenDuringSend = true;
            return { id: { _serialized: "id-42" } };
        });
        expect(seenDuringSend).toBe(true);
        expect(msg.id._serialized).toBe("id-42");
        expect(wasAutomatedSend("id-42", "Your order is ready")).toBe(true);
        // the id match used up the text, so the same words typed by a person later are a person's
        expect(wasAutomatedSend("id-43", "Your order is ready")).toBe(false);
    });
});
