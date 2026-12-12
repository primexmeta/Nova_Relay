import { describe, expect, test } from "bun:test";
import { DEFAULT_FAQ_CONFIG, normalizeFaqConfig, type FaqConfig } from "./config";
import { buildMenu, resolveSelection, step, type FaqSession } from "./engine";

const cfg: FaqConfig = normalizeFaqConfig({
    ...DEFAULT_FAQ_CONFIG,
    questions: [
        { id: "t", question: "Timings?", answer: "10 to 7", children: [] },
        {
            id: "p", question: "Prices", answer: "Choose a category", children: [
                { id: "p1", question: "Sweets", answer: "₹500/kg", children: [] },
            ],
        },
    ],
});
const T0 = 1_000_000;
const menuOf = (r: ReturnType<typeof step>) => r.outputs.find((o) => o.type === "menu");

describe("normalizeFaqConfig", () => {
    test("drops empty questions, caps per-menu count, de-dupes ids", () => {
        const c = normalizeFaqConfig({
            questions: [
                { id: "a", question: "  ", answer: "x" },
                ...Array.from({ length: 12 }, (_, i) => ({ id: "dup", question: `Q${i}`, answer: "" })),
            ],
        });
        expect(c.questions.length).toBe(9);
        expect(new Set(c.questions.map((q) => q.id)).size).toBe(9);
    });
    test("defaults when config is empty", () => {
        expect(normalizeFaqConfig({})).toEqual(DEFAULT_FAQ_CONFIG);
    });
});

describe("buildMenu", () => {
    test("main menu has questions + human + end, no 'main menu' option", () => {
        expect(buildMenu(cfg, null).map((m) => m.kind)).toEqual(["question", "question", "human", "end"]);
    });
    test("sub menu adds a main-menu option", () => {
        expect(buildMenu(cfg, "p").map((m) => m.label)).toEqual(["Sweets", "🏠 Main menu", "👤 Talk to a human", "✅ That's all, thanks"]);
    });
});

describe("resolveSelection", () => {
    const menu = buildMenu(cfg, null);
    test.each([["2", "Prices"], ["2.", "Prices"], ["#1", "Timings?"], ["2️⃣", "Prices"], ["prices", "Prices"], ["timings", "Timings?"]])(
        "%s → %s",
        (text, label) => expect(resolveSelection(menu, { type: "text", text })?.label).toBe(label)
    );
    test("out of range / unknown", () => {
        expect(resolveSelection(menu, { type: "text", text: "9" })).toBeNull();
        expect(resolveSelection(menu, { type: "text", text: "what is this" })).toBeNull();
    });
    test("emoji-insensitive text match", () => {
        expect(resolveSelection(menu, { type: "text", text: "that's all thanks" })?.kind).toBe("end");
    });
});

describe("step", () => {
    test("any first message → welcome + main menu", () => {
        const r = step(cfg, null, { type: "text", text: "hey" }, { now: T0, name: "Rahul" });
        expect(r.event).toBe("welcome");
        expect(r.outputs[0]).toEqual({ type: "text", text: "Hi Rahul! 👋 Welcome. How can we help you today?" });
        expect(menuOf(r)).toMatchObject({ type: "menu", style: "poll" });
        expect(r.session?.node_id).toBeNull();
    });

    test("welcome without a name drops the placeholder cleanly", () => {
        const r = step(cfg, null, { type: "text", text: "hey" }, { now: T0 });
        expect(r.outputs[0]).toEqual({ type: "text", text: "Hi! 👋 Welcome. How can we help you today?" });
    });

    test("full conversation: question with children → sub menu → leaf → main menu → end", () => {
        let s: FaqSession | null = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;

        let r = step(cfg, s, { type: "vote", label: "Prices" }, { now: T0 + 1 });
        expect(r.event).toBe("answer");
        expect(r.outputs[0]).toEqual({ type: "text", text: "*❓ Prices*\n\nChoose a category" });
        expect((menuOf(r) as any).items.map((i: any) => i.label)[0]).toBe("Sweets");
        s = r.session;

        r = step(cfg, s, { type: "text", text: "1" }, { now: T0 + 2 });
        expect(r.question).toBe("Sweets");
        expect(r.session?.node_id).toBeNull(); // leaf → back to main menu
        s = r.session;

        r = step(cfg, s, { type: "text", text: "4" }, { now: T0 + 3 }); // ✅ That's all
        expect(r.event).toBe("end");
        expect(r.session).toBeNull();
    });

    test("no match → no-match message + same menu again", () => {
        const s = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;
        const r = step(cfg, s, { type: "text", text: "blah" }, { now: T0 + 1 });
        expect(r.event).toBe("no_match");
        expect(r.outputs.length).toBe(2);
        expect(r.session?.menu).toEqual(s!.menu);
    });

    test("human option ends the session and asks for a pause", () => {
        const s = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;
        const r = step(cfg, s, { type: "vote", label: "👤 Talk to a human" }, { now: T0 + 1 });
        expect(r).toMatchObject({ event: "human", session: null, pause_hours: 12 });
    });

    test("expired session restarts with the welcome", () => {
        const s = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;
        const r = step(cfg, s, { type: "text", text: "1" }, { now: T0 + 31 * 60_000 });
        expect(r.event).toBe("welcome");
    });

    test("keyword trigger: unrelated first message is not handled", () => {
        const kw = { ...cfg, trigger: "keywords" as const, trigger_keywords: ["menu"] };
        expect(step(kw, null, { type: "text", text: "what's the price" }, { now: T0 }).handled).toBe(false);
        expect(step(kw, null, { type: "text", text: "show menu please" }, { now: T0 }).handled).toBe(true);
    });

    test("vote for unknown option is ignored silently", () => {
        const s = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;
        const r = step(cfg, s, { type: "vote", label: "Old option" }, { now: T0 + 1 });
        expect(r).toMatchObject({ event: "ignored", outputs: [] });
    });

    test("question deleted while session open → main menu", () => {
        const s = step(cfg, null, { type: "text", text: "hi" }, { now: T0 }).session;
        const edited = { ...cfg, questions: cfg.questions.filter((q) => q.id !== "t") };
        const r = step(edited, s, { type: "text", text: "1" }, { now: T0 + 1 }); // old menu: 1 = Timings
        expect(r.event).toBe("main_menu");
    });
});
