import { describe, expect, test } from "bun:test";
import { normalizeCommandsConfig } from "./config";
import { handleCommandInput, matchCommand, parseInput, type CommandContext, type CommandSession } from "./engine";

const step = (s: Record<string, unknown>) => s;

const cfg = normalizeCommandsConfig({
    commands: [
        { id: "info", name: "info", description: "About us", action: "reply", reply_text: "Hi {{name}}! We are open 9–9.", aliases: ["/i", "info"] },
        { id: "admin", name: "broadcast", action: "reply", reply_text: "ok", admins_only: true },
        { id: "grp", name: "rules", action: "reply", reply_text: "Be nice", where: "group" },
        { id: "start", name: "start", action: "faq" },
        {
            id: "order", name: "order", action: "flow", description: "Place an order",
            steps: [
                step({ id: "q1", type: "question", text: "What would you like?", var: "item", input: "options", options: ["Kaju Katli", "Rasgulla"] }),
                step({ id: "q2", type: "question", text: "How many kg?", var: "qty", input: "number", min: 1, max: 50 }),
                step({ id: "c1", type: "condition", cond_var: "qty", op: "gt", value: "10", then_go: "bulk", else_go: "next" }),
                step({ id: "q3", type: "question", text: "Address?", var: "address", input: "text" }),
                step({ id: "a1", type: "action", save: true, notify: { enabled: true, number: "+91 98765 43210" } }),
                step({ id: "e1", type: "end", text: "✅ Order #{{order_id}}: {{qty}} kg {{item}} → {{address}}" }),
                step({ id: "bulk", type: "end", text: "Bulk order of {{qty}} kg — our team will call you." }),
            ],
        },
    ],
});

let refs = 0;
const ctx = (over: Partial<CommandContext> = {}): CommandContext => ({
    now: 1_000_000, name: "Rahul", phone: "919800000001", isGroup: false, isAdmin: false, newRef: () => `R${++refs}`, ...over,
});
const text = (r: ReturnType<typeof handleCommandInput>) => r.outputs.map((o) => (o.type === "text" ? o.text : o.caption)).join("\n---\n");

describe("normalize", () => {
    test("names slugged, reserved/duplicate names dropped", () => {
        const c = normalizeCommandsConfig({ commands: [{ name: "/Order!" }, { name: "order" }, { name: "help" }, { name: "" }] });
        expect(c.commands.map((x) => x.name)).toEqual(["order"]);
    });
});

describe("matchCommand", () => {
    test("prefix, args, aliases", () => {
        expect(matchCommand(cfg, "/info")).toMatchObject({ kind: "command", command: { name: "info" } });
        expect(matchCommand(cfg, "/ORDER 2kg")).toMatchObject({ kind: "command", args: "2kg" });
        expect(matchCommand(cfg, "/i")).toMatchObject({ kind: "command", command: { name: "info" } });
        expect(matchCommand(cfg, "Info")).toMatchObject({ kind: "command", command: { name: "info" } });
        expect(matchCommand(cfg, "info please")).toBeNull(); // plain alias must be the whole message
        expect(matchCommand(cfg, "/help")).toEqual({ kind: "help" });
        expect(matchCommand(cfg, "/cancel")).toEqual({ kind: "cancel" });
        expect(matchCommand(cfg, "/nope")).toEqual({ kind: "unknown", name: "nope" });
        expect(matchCommand(cfg, "hello")).toBeNull();
    });
});

describe("parseInput", () => {
    const q = (input: string, extra: Record<string, unknown> = {}) =>
        normalizeCommandsConfig({ commands: [{ name: "x", steps: [{ type: "question", input, ...extra }] }] }).commands[0]!.steps[0]!;
    test("number with min/max, units allowed", () => {
        expect(parseInput(q("number", { min: 1, max: 5 }), "2 kg")).toBe("2");
        expect(parseInput(q("number", { min: 1, max: 5 }), "9")).toBeNull();
        expect(parseInput(q("number"), "abc")).toBeNull();
    });
    test("phone, email, options", () => {
        expect(parseInput(q("phone"), "+91 98765-43210")).toBe("919876543210");
        expect(parseInput(q("phone"), "123")).toBeNull();
        expect(parseInput(q("email"), "A@B.com")).toBe("a@b.com");
        expect(parseInput(q("options", { options: ["Red", "Blue"] }), "2")).toBe("Blue");
        expect(parseInput(q("options", { options: ["Red", "Blue"] }), "red")).toBe("Red");
        expect(parseInput(q("options", { options: ["Red", "Blue"] }), "green")).toBeNull();
    });
});

describe("handleCommandInput", () => {
    test("reply with variables", () => {
        expect(text(handleCommandInput(cfg, null, "/info", ctx()))).toBe("Hi Rahul! We are open 9–9.");
    });

    test("admins-only and group-only commands", () => {
        expect(handleCommandInput(cfg, null, "/broadcast", ctx()).event).toBe("not_allowed");
        expect(handleCommandInput(cfg, null, "/broadcast", ctx({ isAdmin: true })).event).toBe("reply");
        expect(handleCommandInput(cfg, null, "/rules", ctx()).handled).toBe(false); // group-only, in a DM
        expect(handleCommandInput(cfg, null, "/rules", ctx({ isGroup: true })).event).toBe("reply");
    });

    test("help lists only what this person can use here", () => {
        const t = text(handleCommandInput(cfg, null, "/help", ctx()));
        expect(t).toContain("/info — About us");
        expect(t).toContain("/order — Place an order");
        expect(t).not.toContain("/broadcast");
        expect(t).not.toContain("/rules");
    });

    test("full /order flow: options → number → text → save + notify → end", () => {
        let r = handleCommandInput(cfg, null, "/order", ctx());
        expect(r.event).toBe("flow_started");
        expect(text(r)).toContain("1️⃣ Kaju Katli");
        let s = r.session as CommandSession;

        r = handleCommandInput(cfg, s, "1", ctx());
        expect(text(r)).toBe("How many kg?");
        s = r.session as CommandSession;

        r = handleCommandInput(cfg, s, "2 kg", ctx());
        expect(text(r)).toBe("Address?");
        s = r.session as CommandSession;

        r = handleCommandInput(cfg, s, "MI Road, Jaipur", ctx());
        expect(r.event).toBe("flow_done");
        expect(r.session).toBeNull();
        expect(text(r)).toMatch(/^✅ Order #R\d+: 2 kg Kaju Katli → MI Road, Jaipur$/);
        expect(r.effects.map((e) => e.type)).toEqual(["save", "notify"]);
        expect(r.effects[1]).toMatchObject({ type: "notify", number: "919876543210" });
    });

    test("condition jumps to another step", () => {
        let s = handleCommandInput(cfg, null, "/order", ctx()).session as CommandSession;
        s = handleCommandInput(cfg, s, "Rasgulla", ctx()).session as CommandSession;
        const r = handleCommandInput(cfg, s, "20", ctx());
        expect(text(r)).toBe("Bulk order of 20 kg — our team will call you.");
        expect(r.effects).toEqual([]);
    });

    test("invalid answers re-ask, then give up", () => {
        let s = handleCommandInput(cfg, null, "/order", ctx()).session as CommandSession;
        s = handleCommandInput(cfg, s, "1", ctx()).session as CommandSession;
        let r = handleCommandInput(cfg, s, "lots", ctx());
        expect(r.event).toBe("invalid");
        expect(text(r)).toContain("Please send a number.");
        r = handleCommandInput(cfg, r.session as CommandSession, "x", ctx());
        r = handleCommandInput(cfg, r.session as CommandSession, "y", ctx());
        expect(r.event).toBe("gave_up");
        expect(r.session).toBeNull();
    });

    test("/cancel ends a flow; a new command replaces it; timeout drops it", () => {
        const s = handleCommandInput(cfg, null, "/order", ctx()).session as CommandSession;
        expect(handleCommandInput(cfg, s, "/cancel", ctx())).toMatchObject({ event: "cancelled", session: null });
        expect(handleCommandInput(cfg, s, "/info", ctx())).toMatchObject({ event: "reply", session: null });
        expect(handleCommandInput(cfg, s, "1", ctx({ now: 1_000_000 + 31 * 60_000 })).handled).toBe(false);
    });

    test("faq / ai commands delegate; unknown command replies", () => {
        expect(handleCommandInput(cfg, null, "/start", ctx()).delegate).toEqual({ to: "faq", text: "" });
        expect(text(handleCommandInput(cfg, null, "/zzz", ctx()))).toContain("/help");
        expect(handleCommandInput(cfg, null, "hello there", ctx()).handled).toBe(false);
    });
});
