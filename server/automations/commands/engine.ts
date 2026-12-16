// Pure command engine: (config, session, message) → (messages, side effects, new session).
// No WhatsApp or DB access — the live handler and the dashboard preview share it.

import type { Command, CommandsConfig, FlowStep } from "./config";

export interface CommandSession {
    command_id: string;
    /** index of the question we're waiting on */
    step: number;
    vars: Record<string, string>;
    retries: number;
    updated_at: number;
}

export type CommandOutput = { type: "text"; text: string } | { type: "media"; url: string; caption: string };

export type CommandEffect =
    | { type: "save"; ref: string; command: string; vars: Record<string, string> }
    | { type: "notify"; number: string; text: string }
    | { type: "webhook"; url: string; payload: Record<string, unknown> };

export interface CommandContext {
    now: number;
    name: string;
    /** sender's number (digits) */
    phone: string;
    isGroup: boolean;
    isAdmin: boolean;
    /** fresh short reference for a saved submission */
    newRef: () => string;
}

export type CommandEvent =
    | "reply" | "flow_started" | "flow_step" | "flow_done" | "invalid" | "gave_up"
    | "cancelled" | "help" | "unknown" | "not_allowed" | "delegate";

export interface CommandResult {
    handled: boolean;
    event?: CommandEvent;
    command?: string;
    outputs: CommandOutput[];
    effects: CommandEffect[];
    /** undefined = leave the stored session as is; null = clear it */
    session?: CommandSession | null;
    /** hand the conversation to another automation */
    delegate?: { to: "faq" | "ai"; text: string };
}

const NONE: CommandResult = { handled: false, outputs: [], effects: [] };
const NUMBER_EMOJI = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟", "1️⃣1️⃣", "1️⃣2️⃣"];

export const render = (template: string, vars: Record<string, string>): string =>
    template.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_m, k: string) => vars[k.toLowerCase()] ?? "");

const simplify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();

// ─── command matching ────────────────────────────────────────────────────────

export type CommandMatch =
    | { kind: "command"; command: Command; args: string }
    | { kind: "help" }
    | { kind: "cancel" }
    | { kind: "unknown"; name: string }
    | null;

/** "/order 2kg" → order + args "2kg". Plain-word aliases must be the whole message. */
export const matchCommand = (cfg: CommandsConfig, body: string): CommandMatch => {
    const text = body.trim();
    // "Info  please" and "info please" are the same plain-word alias
    const lower = text.toLowerCase().replace(/\s+/g, " ");
    // "info?" ≈ "info" for plain-word aliases (never for prefixed text: "/info" is the command, not the alias "info")
    const p = cfg.prefix.toLowerCase();
    const plain = lower.startsWith(p) ? "" : simplify(lower);
    const [first = ""] = lower.split(/\s+/);
    const args = text.slice(first.length).trim();

    for (const c of cfg.commands) {
        if (!c.enabled) continue;
        for (const a of c.aliases) {
            const alias = a.replace(/\s+/g, " ");
            if (alias.startsWith(p)) {
                if (first === alias) return { kind: "command", command: c, args };
            } else if (lower === alias || (plain && plain === simplify(alias))) {
                // a plain word must be the whole message; trailing punctuation ("info?") is fine
                return { kind: "command", command: c, args: "" };
            }
        }
    }
    if (!first.startsWith(p) || first.length <= p.length) return null;
    const name = first.slice(p.length);
    if (name === "help" && cfg.help.enabled) return { kind: "help" };
    if (name === cfg.cancel_word) return { kind: "cancel" };
    const command = cfg.commands.find((c) => c.enabled && c.name === name);
    if (command) return { kind: "command", command, args };
    return { kind: "unknown", name };
};

const allowedHere = (c: Command, ctx: CommandContext) =>
    c.where === "both" || (c.where === "group") === ctx.isGroup;

export const helpText = (cfg: CommandsConfig, ctx: CommandContext): string => {
    const visible = cfg.commands.filter((c) => c.enabled && allowedHere(c, ctx) && (!c.admins_only || ctx.isAdmin));
    const lines = visible.map((c) => `${cfg.prefix}${c.name}${c.description ? ` — ${c.description}` : ""}`);
    lines.push(`${cfg.prefix}${cfg.cancel_word} — stop the current step-by-step chat`);
    return `${cfg.help.title}\n\n${lines.join("\n")}`;
};

// ─── answers & conditions ────────────────────────────────────────────────────

/** Validates an answer for a question. Returns the value to store, or null when invalid. */
export const parseInput = (step: FlowStep, raw: string): string | null => {
    const t = raw.trim();
    if (!t) return null;
    switch (step.input) {
        case "number": {
            const m = /-?\d+(?:[.,]\d+)?/.exec(t);
            if (!m) return null;
            const n = Number(m[0].replace(",", "."));
            if (step.min !== null && n < step.min) return null;
            if (step.max !== null && n > step.max) return null;
            return String(n);
        }
        case "phone": {
            const digits = t.replace(/\D/g, "");
            return digits.length >= 10 && digits.length <= 15 ? digits : null;
        }
        case "email":
            return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t) ? t.toLowerCase() : null;
        case "options": {
            const n = /^#?\s*(\d{1,2})\s*[.)]?$/.exec(t)?.[1];
            const emoji = NUMBER_EMOJI.indexOf(t);
            const idx = emoji >= 0 ? emoji : n ? Number(n) - 1 : -1;
            if (idx >= 0) return step.options[idx] ?? null;
            const s = simplify(t);
            return step.options.find((o) => simplify(o) === s) ?? null;
        }
        default:
            return t.slice(0, 1000);
    }
};

export const evaluate = (step: FlowStep, vars: Record<string, string>): boolean => {
    const actual = vars[step.cond_var] ?? "";
    const expected = step.value.trim();
    const a = actual.toLowerCase();
    const e = expected.toLowerCase();
    switch (step.op) {
        case "equals": return a === e;
        case "not_equals": return a !== e;
        case "contains": return !!e && a.includes(e);
        case "gt": return Number(actual) > Number(expected);
        case "lt": return Number(actual) < Number(expected);
        case "is_set": return actual.trim() !== "";
    }
};

const questionText = (step: FlowStep, vars: Record<string, string>) => {
    const q = render(step.text, vars);
    return step.input === "options" && step.options.length
        ? `${q}\n\n${step.options.map((o, i) => `${NUMBER_EMOJI[i] ?? `${i + 1}.`} ${o}`).join("\n")}\n\n_Reply with a number_`
        : q;
};

const DEFAULT_ERROR: Record<FlowStep["input"], string> = {
    text: "Please type your answer.",
    number: "Please send a number.",
    phone: "Please send a valid phone number.",
    email: "Please send a valid email address.",
    options: "Please choose one of the options (reply with its number).",
};

const summaryOf = (vars: Record<string, string>) =>
    Object.entries(vars).filter(([k]) => !["name", "phone", "prefix", "args", "order_id", "ref"].includes(k)).map(([k, v]) => `${k}: ${v}`).join("\n");

// ─── flow runner ─────────────────────────────────────────────────────────────

/**
 * Runs steps from `from` until a question (wait for the answer) or the end.
 * Messages, conditions and actions don't wait.
 */
export const runFrom = (
    cfg: CommandsConfig,
    cmd: Command,
    from: number,
    vars: Record<string, string>,
    ctx: CommandContext
): { outputs: CommandOutput[]; effects: CommandEffect[]; session: CommandSession | null } => {
    const outputs: CommandOutput[] = [];
    const effects: CommandEffect[] = [];
    let i = from;
    for (let guard = 0; guard < 200; guard++) {
        const step = cmd.steps[i];
        if (!step) return { outputs, effects, session: null };
        switch (step.type) {
            case "message":
                if (step.text.trim()) outputs.push({ type: "text", text: render(step.text, vars) });
                i++;
                break;
            case "question":
                outputs.push({ type: "text", text: questionText(step, vars) });
                return { outputs, effects, session: { command_id: cmd.id, step: i, vars, retries: 0, updated_at: ctx.now } };
            case "condition": {
                const target = evaluate(step, vars) ? step.then_go : step.else_go;
                if (target === "end") return { outputs, effects, session: null };
                const idx = target === "next" ? -1 : cmd.steps.findIndex((s) => s.id === target);
                i = idx >= 0 ? idx : i + 1;
                break;
            }
            case "action": {
                if (step.save) {
                    vars = { ...vars, order_id: ctx.newRef() };
                    vars.ref = vars.order_id!;
                    effects.push({ type: "save", ref: vars.order_id!, command: cmd.name, vars });
                }
                const notifyDigits = step.notify.number.replace(/\D/g, "");
                if (step.notify.enabled && notifyDigits.length >= 8) {
                    const text = step.notify.text.trim()
                        ? render(step.notify.text, vars)
                        : `🔔 *New ${cfg.prefix}${cmd.name}*${vars.order_id ? ` #${vars.order_id}` : ""}\nFrom: ${vars.name || ""} (+${vars.phone})\n\n${summaryOf(vars)}`;
                    effects.push({ type: "notify", number: notifyDigits, text });
                }
                if (step.webhook.enabled && /^https?:\/\//i.test(step.webhook.url)) {
                    effects.push({
                        type: "webhook",
                        url: step.webhook.url,
                        payload: { command: cmd.name, ref: vars.order_id ?? null, contact: { name: vars.name, phone: vars.phone }, data: vars, at: new Date(ctx.now).toISOString() },
                    });
                }
                i++;
                break;
            }
            case "end":
                if (step.text.trim()) outputs.push({ type: "text", text: render(step.text, vars) });
                return { outputs, effects, session: null };
        }
    }
    return { outputs, effects, session: null }; // loop guard (a condition pointing backwards forever)
};

// ─── main entry ──────────────────────────────────────────────────────────────

export const handleCommandInput = (
    cfg: CommandsConfig,
    prev: CommandSession | null,
    body: string,
    ctx: CommandContext
): CommandResult => {
    const live = prev && ctx.now - prev.updated_at < cfg.timeout_minutes * 60_000 ? prev : null;
    const liveCmd = live ? cfg.commands.find((c) => c.id === live.command_id && c.enabled) : undefined;
    const match = matchCommand(cfg, body);
    const baseVars = { name: ctx.name, phone: ctx.phone, prefix: cfg.prefix };

    if (match?.kind === "cancel") {
        return live
            ? { handled: true, event: "cancelled", outputs: [{ type: "text", text: "❌ Cancelled." }], effects: [], session: null }
            : { handled: true, event: "cancelled", outputs: [{ type: "text", text: "Nothing to cancel 🙂" }], effects: [] };
    }
    if (match?.kind === "help") {
        return { handled: true, event: "help", outputs: [{ type: "text", text: helpText(cfg, ctx) }], effects: [] };
    }

    if (match?.kind === "command") {
        const c = match.command;
        if (!allowedHere(c, ctx)) return NONE;
        if (c.admins_only && !ctx.isAdmin) {
            return { handled: true, event: "not_allowed", command: c.name, outputs: [{ type: "text", text: "🔒 This command is only for admins." }], effects: [] };
        }
        const vars = { ...baseVars, args: match.args };
        // a new command replaces any flow that was running
        switch (c.action) {
            case "reply": {
                const text = render(c.reply_text, vars);
                const outputs: CommandOutput[] = c.media_url
                    ? [{ type: "media", url: c.media_url, caption: text }]
                    : [{ type: "text", text: text || "✅" }];
                return { handled: true, event: "reply", command: c.name, outputs, effects: [], session: live ? null : undefined };
            }
            case "flow": {
                const r = runFrom(cfg, c, 0, vars, ctx);
                return { handled: true, event: r.session ? "flow_started" : "flow_done", command: c.name, ...r };
            }
            case "faq":
            case "ai":
                return { handled: true, event: "delegate", command: c.name, outputs: [], effects: [], session: live ? null : undefined, delegate: { to: c.action, text: match.args } };
        }
    }

    // answering the question of a running flow
    if (live && liveCmd) {
        const step = liveCmd.steps[live.step];
        if (!step || step.type !== "question") return { handled: false, outputs: [], effects: [], session: null };
        const value = parseInput(step, body);
        if (value === null) {
            const retries = live.retries + 1;
            if (retries >= cfg.max_retries) {
                return { handled: true, event: "gave_up", command: liveCmd.name, outputs: [{ type: "text", text: `Too many invalid answers — stopped. Send ${cfg.prefix}${liveCmd.name} to start again.` }], effects: [], session: null };
            }
            return {
                handled: true, event: "invalid", command: liveCmd.name,
                outputs: [{ type: "text", text: `${step.error_text.trim() || DEFAULT_ERROR[step.input]}\n\n${questionText(step, live.vars)}` }],
                effects: [], session: { ...live, retries, updated_at: ctx.now },
            };
        }
        const r = runFrom(cfg, liveCmd, live.step + 1, { ...live.vars, [step.var]: value }, ctx);
        return { handled: true, event: r.session ? "flow_step" : "flow_done", command: liveCmd.name, ...r };
    }

    if (match?.kind === "unknown" && cfg.unknown_reply.enabled) {
        return { handled: true, event: "unknown", outputs: [{ type: "text", text: render(cfg.unknown_reply.text, baseVars) }], effects: [] };
    }
    return NONE;
};
