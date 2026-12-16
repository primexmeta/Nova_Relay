import { describe, expect, test } from "vitest";
import { withCommandsDefaults } from "../../../lib/automations/commands";
import { normalizeCommandsConfig } from "./config";
import { handleCommandInput, matchCommand, type CommandContext } from "./engine";

const ctx: CommandContext = { now: 1_000_000, name: "Rahul", phone: "919800000001", isGroup: false, isAdmin: false, newRef: () => "REF1" };

describe("matchCommand aliases", () => {
    const cfg = normalizeCommandsConfig({
        commands: [
            { id: "a", name: "info", action: "reply", reply_text: "info", aliases: ["opening hours", "/i"] },
            { id: "b", name: "hours", action: "reply", reply_text: "hours", aliases: ["info"] },
        ],
    });
    const name = (body: string) => {
        const m = matchCommand(cfg, body);
        return m?.kind === "command" ? m.command.name : m?.kind ?? null;
    };

    test("plain alias tolerates case, extra spaces and trailing punctuation, but must be the whole message", () => {
        expect(name("Opening   Hours?")).toBe("info");
        expect(name("what are your opening hours")).toBeNull();
    });

    test("a prefixed command name beats another command's plain-word alias", () => {
        expect(name("/info")).toBe("info");
        expect(name("info")).toBe("hours");
        expect(name("info!")).toBe("hours");
    });

    test("prefixed alias keeps its arguments", () => {
        const m = matchCommand(cfg, "/i  2 kg");
        expect(m).toMatchObject({ kind: "command", args: "2 kg" });
    });
});

describe("flow action notify text", () => {
    test("the default alert lists the answers but not internal vars like the prefix", () => {
        const cfg = normalizeCommandsConfig({
            commands: [{
                id: "o", name: "order", action: "flow", steps: [
                    { id: "q", type: "question", text: "Item?", var: "item" },
                    { id: "a", type: "action", save: true, notify: { enabled: true, number: "+91 98765 43210" } },
                ],
            }],
        });
        const start = handleCommandInput(cfg, null, "/order", ctx);
        const done = handleCommandInput(cfg, start.session!, "Laddoo", ctx);
        const notify = done.effects.find((e) => e.type === "notify");
        expect(notify).toBeDefined();
        const text = (notify as { text: string }).text;
        expect(text).toContain("item: Laddoo");
        expect(text).not.toContain("prefix");
    });
});

describe("withCommandsDefaults (dashboard / API save path)", () => {
    test("fills missing command and step fields so partial configs from the API can be validated", () => {
        const c = withCommandsDefaults({ commands: [{ name: "order", action: "flow", steps: [{ type: "question", text: "Item?" }] }, { name: "hi", reply_text: "Hello" }] });
        expect(c.commands[0]).toMatchObject({ id: "cmd1", aliases: [], enabled: true, where: "dm", media_url: "" });
        expect(c.commands[0]!.steps[0]).toMatchObject({ id: "s1", type: "question", input: "text", options: [], notify: { enabled: false }, webhook: { enabled: false }, then_go: "next" });
        expect(c.commands[1]).toMatchObject({ action: "reply", steps: [] });
    });

    test("keeps what the editor sends", () => {
        const step = { id: "x", type: "end", text: "Bye", var: "v", input: "text", options: [], min: null, max: null, error_text: "", cond_var: "", op: "equals", value: "", then_go: "next", else_go: "end", save: false, notify: { enabled: true, number: "1", text: "t" }, webhook: { enabled: false, url: "" } };
        const cmd = { id: "k", name: "bye", aliases: ["/b"], description: "d", enabled: false, where: "both", admins_only: true, action: "flow", reply_text: "", media_url: "", steps: [step] };
        expect(withCommandsDefaults({ commands: [cmd] }).commands[0]).toEqual(cmd);
    });
});
