// End-to-end checks of the DM automations (prompt based, conditions based, FAQ, commands, business hours,
// auto translation) through the real processor, the real card save path and a throwaway SQLite database.
// WhatsApp is a fake sender that records what would have been sent; the AI provider is a fake too.
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { ChatSender } from "../../server/channels/types";

// ── fake AI: off by default (no provider configured), switched on per test ──────────────────────────────
const ai = vi.hoisted(() => ({
    on: false,
    calls: [] as Array<{ tool?: string; messages: unknown }>,
    reply: "AI says hi",
    translation: { already_in_target_language: false, translated_text: "Hello, I want to order" } as Record<string, unknown>,
}));
vi.mock("../../lib/ai/config", async (orig) => ({
    ...(await orig<object>()),
    getAiFor: async () => {
        if (!ai.on) return null;
        return {
            model: "fake-model",
            connection: { id: "fake", name: "Fake", type: "anthropic" },
            provider: {
                listModels: async () => [],
                chat: async (r: { tool?: { name: string }; messages: unknown }) => {
                    ai.calls.push({ tool: r.tool?.name, messages: r.messages });
                    const usage = { input_tokens: 1, output_tokens: 1 };
                    return r.tool
                        ? { text: "", toolInput: ai.translation, usage, refused: false, stopReason: "tool_use", raw: {} }
                        : { text: ai.reply, toolInput: null, usage, refused: false, stopReason: "end_turn", raw: {} };
                },
            },
        };
    },
}));

const { processWhatsAppAutomation, processWhatsAppPollVote } = await import("../../server/helpers/src/whatsappAutomationProcessor");
const { saveAutomationCard, setAutomationCardEnabled } = await import("../../server/data/src/automation/cards");
const { createFlow } = await import("../../server/data/src/automation/flows");

// ── fake WhatsApp ───────────────────────────────────────────────────────────────────────────────────────
type Sent = { to: string; text: string; poll?: string[]; pollId?: string };
let sent: Sent[] = [];
let polls = 0;
const sender: ChatSender = {
    channel: "web",
    sendText: async (to, text) => {
        sent.push({ to, text });
        return { id: `m${sent.length}` };
    },
    sendMediaUrl: async (to, url, caption) => {
        sent.push({ to, text: `[media ${url}] ${caption ?? ""}` });
        return { id: `m${sent.length}` };
    },
    sendMenu: async (to, title, labels) => {
        const pollId = `poll${++polls}`;
        sent.push({ to, text: title, poll: labels, pollId });
        return { id: pollId };
    },
    react: async () => {},
    sendMediaBytes: async (to) => {
        sent.push({ to, text: "[bytes]" });
        return {};
    },
    setBlocked: async () => {},
};

let n = 0;
/** a fresh contact per test, so sessions / pauses / opt-outs never leak between tests */
const contact = (suffix = "@c.us") => `9198${String(1_000_000 + ++n).padStart(8, "0")}${suffix}`;
const dm = (from: string, body: string) => processWhatsAppAutomation(from, body, undefined, "Rahul", { sender });
const texts = () => sent.map((s) => s.text);

const MY_CARDS = ["prompt_based", "faq", "command_based", "business_hours", "auto_translation", "conditions_based"] as const;

const save = async (key: string, config: unknown, enabled = true) => {
    const r = await saveAutomationCard(key, config, enabled);
    expect(r.error, JSON.stringify(r)).toBeUndefined();
};

const PROMPT = { system_prompt: "We sell sweets.", reply_delay_seconds: 0, restricted_topics: ["politics"] };
const OPEN_ALL_WEEK = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, { enabled: true, open: "00:00", close: "00:00" }]));
const CLOSED_ALL_WEEK = Object.fromEntries(["sun", "mon", "tue", "wed", "thu", "fri", "sat"].map((d) => [d, { enabled: false, open: "09:00", close: "18:00" }]));

beforeEach(async () => {
    sent = [];
    ai.on = false;
    ai.calls = [];
    ai.reply = "AI says hi";
    for (const key of MY_CARDS) await setAutomationCardEnabled(key, false);
});

describe("nothing on", () => {
    test("no card enabled → nothing is sent", async () => {
        await dm(contact(), "hello");
        expect(sent).toEqual([]);
    });
});

describe("prompt based AI", () => {
    test("AI reply goes to the sender with the incoming message as the last turn", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        const from = contact();
        await dm(from, "Do you have laddoo?");
        expect(sent).toEqual([{ to: from, text: "AI says hi" }]);
        const msgs = ai.calls[0]!.messages as Array<{ role: string; content: string }>;
        expect(msgs.at(-1)).toEqual({ role: "user", content: "Do you have laddoo?" });
    });

    test("disabled card: no reply even with AI configured", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT, false);
        await dm(contact(), "hello");
        expect(sent).toEqual([]);
        expect(ai.calls).toEqual([]);
    });

    test("no AI provider configured: no crash, no fallback message when no provider is set", async () => {
        await save("prompt_based", { ...PROMPT, fallback_message: "We'll get back to you." });
        const from = contact();
        await dm(from, "Do you have laddoo?");
        expect(texts()).toEqual([]);
    });

    test("no AI provider configured and silent fallback: nothing sent", async () => {
        await save("prompt_based", { ...PROMPT, fallback_mode: "silent" });
        await dm(contact(), "Do you have laddoo?");
        expect(sent).toEqual([]);
    });

    test("restricted topic → fallback message without calling the AI", async () => {
        ai.on = true;
        await save("prompt_based", { ...PROMPT, fallback_message: "Only sweets here." });
        await dm(contact(), "What about politics?");
        expect(texts()).toEqual(["Only sweets here."]);
        expect(ai.calls).toEqual([]);
    });

    test("handover keyword → handover message, then the AI stays quiet for that contact", async () => {
        ai.on = true;
        await save("prompt_based", { ...PROMPT, handover: { enabled: true, keywords: ["human"], message: "A person will reply.", pause_hours: 2 } });
        const from = contact();
        await dm(from, "I want a human please");
        await dm(from, "hello?");
        expect(texts()).toEqual(["A person will reply."]);
        expect(ai.calls).toEqual([]);
        // other contacts are not paused
        await dm(contact(), "hello");
        expect(texts()).toEqual(["A person will reply.", "AI says hi"]);
    });

    test("excluded number gets no reply (with or without +country code)", async () => {
        ai.on = true;
        const from = contact();
        await save("prompt_based", { ...PROMPT, excluded_numbers: [`+${from.slice(0, 2)} ${from.slice(2, 12)}`] });
        await dm(from, "hello");
        expect(sent).toEqual([]);
    });

    test("an @lid contact is answered like any other", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        const from = contact("@lid");
        await dm(from, "hi");
        expect(sent).toEqual([{ to: from, text: "AI says hi" }]);
    });

    test("empty / whitespace-only body does not crash", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await expect(dm(contact(), "   ")).resolves.toBeUndefined();
    });
});

describe("opt-out", () => {
    test("STOP → ack once, then nothing from any automation", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("faq", { trigger: "any" });
        const from = contact();
        await dm(from, "STOP");
        await dm(from, "hello");
        expect(texts()).toHaveLength(1);
        expect(texts()[0]).toMatch(/unsubscribed/);
        expect(ai.calls).toEqual([]);
    });
});

describe("commands", () => {
    const COMMANDS = {
        commands: [
            { id: "info", name: "info", description: "About us", action: "reply", reply_text: "Hi {{name}}! Open 9–9.", aliases: ["/i", "Opening hours"] },
            { id: "ask", name: "ask", action: "ai" },
            {
                id: "order", name: "order", action: "flow",
                steps: [
                    { id: "q1", type: "question", text: "Which sweet?", var: "item", input: "options", options: ["Laddoo", "Barfi"] },
                    { id: "e1", type: "end", text: "Ordered {{item}}." },
                ],
            },
        ],
    };

    test("a command wins over FAQ and AI (only the command replies)", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("faq", { trigger: "any" });
        await save("command_based", COMMANDS);
        const from = contact();
        await dm(from, "/INFO");
        expect(texts()).toEqual(["Hi Rahul! Open 9–9."]);
        expect(ai.calls).toEqual([]);
    });

    test("aliases: prefixed with args, and plain words with odd spacing / punctuation", async () => {
        await save("command_based", COMMANDS);
        await dm(contact(), "/i now");
        await dm(contact(), "  opening   HOURS? ");
        expect(texts()).toEqual(["Hi Rahul! Open 9–9.", "Hi Rahul! Open 9–9."]);
    });

    test("a plain sentence that only contains an alias is not a command", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("command_based", COMMANDS);
        await dm(contact(), "what are your opening hours today");
        expect(texts()).toEqual(["AI says hi"]);
    });

    test("unknown /command gets the unknown reply; help lists commands", async () => {
        await save("command_based", COMMANDS);
        await dm(contact(), "/nope");
        await dm(contact(), "/help");
        expect(texts()[0]).toMatch(/don't know that command\. Send \/help/);
        expect(texts()[1]).toMatch(/\/info — About us/);
    });

    test("a running flow owns the chat: its answer does not reach the AI; the flow ends", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("command_based", COMMANDS);
        const from = contact();
        await dm(from, "/order");
        await dm(from, "2");
        await dm(from, "thanks");
        expect(texts()[0]).toMatch(/^Which sweet\?/);
        expect(texts()[1]).toBe("Ordered Barfi.");
        expect(texts()[2]).toBe("AI says hi");
        expect(ai.calls).toHaveLength(1);
    });

    test("AI command with no AI configured says so instead of staying silent", async () => {
        await save("prompt_based", PROMPT);
        await save("command_based", COMMANDS);
        await dm(contact(), "/ask what is barfi");
        expect(texts()).toEqual(["The AI assistant isn't available right now."]);
    });

    test("disabled commands card: /info falls through to the AI", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("command_based", COMMANDS, false);
        await dm(contact(), "/info");
        expect(texts()).toEqual(["AI says hi"]);
    });
});

describe("FAQ", () => {
    const FAQ = {
        trigger: "keywords",
        trigger_keywords: ["menu"],
        welcome_message: "Hi {{name}}!",
        questions: [
            { id: "t", question: "Timings?", answer: "10 to 7", children: [] },
            { id: "p", question: "Prices", answer: "Pick one", children: [{ id: "p1", question: "Laddoo", answer: "₹500/kg", children: [] }] },
        ],
    };

    test("keyword opens the poll menu; a poll vote answers and opens the follow-up menu", async () => {
        await save("faq", FAQ);
        const from = contact();
        await dm(from, "show me the MENU");
        expect(texts()[0]).toBe("Hi Rahul!");
        const menu = sent[1]!;
        expect(menu.poll).toEqual(["Timings?", "Prices", "👤 Talk to a human", "✅ That's all, thanks"]);

        await processWhatsAppPollVote(from, menu.pollId!, from, ["Prices"], sender);
        expect(sent[2]!.text).toContain("Pick one");
        expect(sent[3]!.poll).toEqual(["Laddoo", "🏠 Main menu", "👤 Talk to a human", "✅ That's all, thanks"]);

        // a vote on the old menu is ignored; typing the number works on the new one
        await processWhatsAppPollVote(from, menu.pollId!, from, ["Timings?"], sender);
        expect(sent).toHaveLength(4);
        await dm(from, "1");
        expect(sent[4]!.text).toContain("₹500/kg");
    });

    test("no keyword → FAQ stays out of the way and the AI answers", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("faq", FAQ);
        await dm(contact(), "do you deliver?");
        expect(texts()).toEqual(["AI says hi"]);
    });

    test("talk to a human pauses FAQ and AI for that chat", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("faq", FAQ);
        const from = contact();
        await dm(from, "menu");
        await dm(from, "Talk to a human");
        await dm(from, "hello?");
        await dm(from, "menu");
        expect(texts().slice(2)).toEqual(["Sure! A team member will reply to you shortly. 🙏"]);
        expect(ai.calls).toEqual([]);
    });

    test("votes from an opted-out chat are ignored", async () => {
        await save("faq", FAQ);
        const from = contact();
        await dm(from, "menu");
        const pollId = sent[1]!.pollId!;
        await dm(from, "stop");
        const before = sent.length;
        await processWhatsAppPollVote(from, pollId, from, ["Timings?"], sender);
        expect(sent).toHaveLength(before);
    });

    test("disabled FAQ: keyword does nothing", async () => {
        await save("faq", FAQ, false);
        await dm(contact(), "menu");
        expect(sent).toEqual([]);
    });
});

describe("business hours", () => {
    test("closed: away message once per cooldown; FAQ / commands / AI stay quiet", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("faq", { trigger: "any" });
        await save("command_based", { commands: [{ id: "i", name: "info", action: "reply", reply_text: "x" }] });
        await save("business_hours", { hours: CLOSED_ALL_WEEK, away_message: "Closed now ({{hours}}).", cooldown_hours: 6 });
        const from = contact();
        await dm(from, "hello");
        await dm(from, "/info");
        expect(texts()).toEqual(["Closed now (closed)."]);
        expect(ai.calls).toEqual([]);
    });

    test("open (00:00–00:00 every day = all day): nothing from business hours, the AI answers", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("business_hours", { hours: OPEN_ALL_WEEK, away_message: "Closed." });
        await dm(contact(), "hello");
        expect(texts()).toEqual(["AI says hi"]);
    });

    test("excluded number is always treated as open", async () => {
        const from = contact();
        await save("business_hours", { hours: CLOSED_ALL_WEEK, away_message: "Closed.", excluded_numbers: [from.split("@")[0]] });
        await dm(from, "hello");
        expect(sent).toEqual([]);
    });

    test("a bad timezone is refused on save", async () => {
        const r = await saveAutomationCard("business_hours", { timezone: "Mars/Olympus", away_message: "Closed." }, true);
        expect(r.error).toBe("invalid_input");
    });
});

describe("conditions based flows", () => {
    test("trigger keyword starts the flow; a reply picks the branch; the flow then ends and the AI takes over", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        const kw = `deliver${++n}`;
        const flow = await createFlow({
            name: `Delivery ${kw}`,
            trigger_keywords: [kw],
            steps: [
                { id: "s1", message: "Do you want delivery?", options: [{ match: ["yes"], next_step: "s2" }, { match: ["no"], next_step: "s3" }], fallback_step: null },
                { id: "s2", message: "Send your address.", options: [], fallback_step: null },
                { id: "s3", message: "OK, pick up in store.", options: [], fallback_step: null },
            ],
        });
        expect(flow.error).toBeUndefined();
        await setAutomationCardEnabled("conditions_based", true);
        const from = contact();
        await dm(from, `can you ${kw}?`);
        await dm(from, "No thanks");
        await dm(from, "ok");
        expect(texts()).toEqual(["Do you want delivery?", "OK, pick up in store.", "AI says hi"]);
    });
});

describe("auto translation", () => {
    test("a message not in the target language gets a translation; the AI reply still goes out", async () => {
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("auto_translation", { target_language: "English", scope: "dms" });
        const from = contact();
        await dm(from, "Hola, quiero pedir");
        await vi.waitFor(() => expect(texts()).toContain("🌐 Hello, I want to order"));
        expect(texts()).toContain("AI says hi");
    });

    test("already in the target language → no translation", async () => {
        ai.on = true;
        ai.translation = { already_in_target_language: true, translated_text: "" };
        await save("auto_translation", { target_language: "English", scope: "both" });
        await dm(contact(), "Hello there");
        await new Promise((r) => setTimeout(r, 50));
        expect(sent).toEqual([]);
        ai.translation = { already_in_target_language: false, translated_text: "Hello, I want to order" };
    });

    test("no AI configured → no translation and no crash; scope 'groups' skips DMs", async () => {
        await save("auto_translation", { target_language: "English", scope: "both" });
        await dm(contact(), "Hola");
        ai.on = true;
        await save("auto_translation", { target_language: "English", scope: "groups" });
        await dm(contact(), "Hola");
        await new Promise((r) => setTimeout(r, 50));
        expect(sent).toEqual([]);
        expect(ai.calls).toEqual([]);
    });

    test("empty target language is refused on save", async () => {
        const r = await saveAutomationCard("auto_translation", { target_language: "  " }, true);
        expect(r.error).toBe("invalid_input");
    });
});

describe("per-chat AI switch", () => {
    test("a chat turned off gets no bot reply; turned back on, the AI answers again", async () => {
        const { setChatAi } = await import("../../server/data/src/chatAi/chatAi");
        ai.on = true;
        await save("prompt_based", PROMPT);
        const from = contact();
        await setChatAi(from, false);
        await dm(from, "Do you have laddoo?");
        expect(sent).toEqual([]);
        expect(ai.calls).toEqual([]);
        await setChatAi(from, true);
        await dm(from, "Do you have laddoo?");
        expect(texts()).toEqual(["AI says hi"]);
    });

    test("a paused chat gets nothing from the AI, commands or business hours; other chats still do", async () => {
        const { pauseChatAi } = await import("../../server/data/src/chatAi/chatAi");
        ai.on = true;
        await save("prompt_based", PROMPT);
        await save("business_hours", { hours: CLOSED_ALL_WEEK, away_message: "We are closed.", cooldown_hours: 6 });
        const paused = contact();
        await pauseChatAi(paused, 2, "You replied in this chat");
        await dm(paused, "hello");
        expect(sent).toEqual([]);
        const other = contact();
        await dm(other, "hello");
        expect(sent).toEqual([{ to: other, text: "We are closed." }]);
    });

    test("an opt-out still works in a chat that is off", async () => {
        const { setChatAi } = await import("../../server/data/src/chatAi/chatAi");
        ai.on = true;
        await save("prompt_based", PROMPT);
        const from = contact();
        await setChatAi(from, false);
        await dm(from, "STOP");
        await dm(from, "hello");
        expect(ai.calls).toEqual([]);
    });
});
