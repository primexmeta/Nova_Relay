// Config contract for the "Command based automation" card (automations.key = 'command_based').
// Each command (/order, /info …) runs its own action: a reply, a step flow, the FAQ menu
// or an AI answer. apps/web mirrors this in apps/web/lib/automations/commands.ts.

export type CommandAction = "reply" | "flow" | "faq" | "ai";
export type CommandWhere = "dm" | "group" | "both";
export type StepType = "message" | "question" | "condition" | "action" | "end";
export type InputType = "text" | "number" | "phone" | "email" | "options";
export type CondOp = "equals" | "not_equals" | "contains" | "gt" | "lt" | "is_set";

/** One step of a command flow. Flat on purpose: unused fields are ignored per type. */
export interface FlowStep {
    id: string;
    type: StepType;
    /** message / question / end text — supports {{variables}} */
    text: string;
    // question
    var: string;
    input: InputType;
    options: string[];
    min: number | null;
    max: number | null;
    error_text: string;
    // condition — targets are "next", "end" or a step id
    cond_var: string;
    op: CondOp;
    value: string;
    then_go: string;
    else_go: string;
    // action
    save: boolean;
    notify: { enabled: boolean; number: string; text: string };
    webhook: { enabled: boolean; url: string };
}

export interface Command {
    id: string;
    /** without the prefix, e.g. "order" */
    name: string;
    /** extra triggers: "/o", or a plain word like "order" (must be the whole message) */
    aliases: string[];
    description: string;
    enabled: boolean;
    where: CommandWhere;
    admins_only: boolean;
    action: CommandAction;
    reply_text: string;
    media_url: string;
    steps: FlowStep[];
}

export interface CommandsConfig {
    prefix: string;
    commands: Command[];
    help: { enabled: boolean; title: string };
    cancel_word: string;
    timeout_minutes: number;
    max_retries: number;
    unknown_reply: { enabled: boolean; text: string };
    /** numbers allowed to use admins-only commands */
    admin_numbers: string[];
}

export const MAX_COMMANDS = 50;
export const MAX_STEPS = 40;
export const RESERVED = ["help", "cancel"];

export const DEFAULT_COMMANDS_CONFIG: CommandsConfig = {
    prefix: "/",
    commands: [],
    help: { enabled: true, title: "📋 *Available commands*" },
    cancel_word: "cancel",
    timeout_minutes: 30,
    max_retries: 3,
    unknown_reply: { enabled: true, text: "🤔 I don't know that command. Send {{prefix}}help to see all commands." },
    admin_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : []);
const numOrNull = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const oneOf = <T extends string>(v: unknown, opts: readonly T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
/** command / variable names: lowercase letters, digits, _ and - */
export const slug = (s: string) => s.trim().toLowerCase().replace(/^[/!#.]+/, "").replace(/[^a-z0-9_-]/g, "").slice(0, 32);

const normalizeStep = (raw: unknown, i: number): FlowStep => {
    const s = obj(raw);
    const n = obj(s.notify);
    const w = obj(s.webhook);
    return {
        id: str(s.id).trim() || `s${i + 1}`,
        type: oneOf(s.type, ["message", "question", "condition", "action", "end"] as const, "message"),
        text: str(s.text),
        var: slug(str(s.var)) || `answer${i + 1}`,
        input: oneOf(s.input, ["text", "number", "phone", "email", "options"] as const, "text"),
        options: Array.from(new Set(list(s.options))).slice(0, 12),
        min: numOrNull(s.min),
        max: numOrNull(s.max),
        error_text: str(s.error_text),
        cond_var: slug(str(s.cond_var)),
        op: oneOf(s.op, ["equals", "not_equals", "contains", "gt", "lt", "is_set"] as const, "equals"),
        value: str(s.value),
        then_go: str(s.then_go, "next") || "next",
        else_go: str(s.else_go, "next") || "next",
        save: bool(s.save, true),
        notify: { enabled: bool(n.enabled, false), number: str(n.number).trim(), text: str(n.text) },
        webhook: { enabled: bool(w.enabled, false), url: str(w.url).trim() },
    };
};

export const normalizeCommandsConfig = (raw: unknown): CommandsConfig => {
    const r = obj(raw);
    const d = DEFAULT_COMMANDS_CONFIG;
    const help = obj(r.help);
    const unknown = obj(r.unknown_reply);
    const seenIds = new Set<string>();
    const seenNames = new Set<string>(RESERVED);
    const commands: Command[] = [];
    for (const [i, rawCmd] of (Array.isArray(r.commands) ? r.commands : []).slice(0, MAX_COMMANDS).entries()) {
        const c = obj(rawCmd);
        const name = slug(str(c.name));
        if (!name || seenNames.has(name)) continue; // empty, duplicate or reserved
        seenNames.add(name);
        let id = str(c.id).trim() || `cmd${i + 1}`;
        while (seenIds.has(id)) id += "_";
        seenIds.add(id);
        const stepIds = new Set<string>();
        commands.push({
            id,
            name,
            aliases: Array.from(new Set(list(c.aliases).map((a) => a.toLowerCase()))).slice(0, 10),
            description: str(c.description).trim(),
            enabled: bool(c.enabled, true),
            where: oneOf(c.where, ["dm", "group", "both"] as const, "dm"),
            admins_only: bool(c.admins_only, false),
            action: oneOf(c.action, ["reply", "flow", "faq", "ai"] as const, "reply"),
            reply_text: str(c.reply_text),
            media_url: str(c.media_url).trim(),
            steps: (Array.isArray(c.steps) ? c.steps : []).slice(0, MAX_STEPS).map(normalizeStep).map((s) => {
                while (stepIds.has(s.id)) s.id += "_";
                stepIds.add(s.id);
                return s;
            }),
        });
    }
    return {
        prefix: str(r.prefix, d.prefix).trim().slice(0, 3) || d.prefix,
        commands,
        help: { enabled: bool(help.enabled, d.help.enabled), title: str(help.title, d.help.title) },
        cancel_word: slug(str(r.cancel_word)) || d.cancel_word,
        timeout_minutes: typeof r.timeout_minutes === "number" ? Math.min(1440, Math.max(1, Math.round(r.timeout_minutes))) : d.timeout_minutes,
        max_retries: typeof r.max_retries === "number" ? Math.min(10, Math.max(1, Math.round(r.max_retries))) : d.max_retries,
        unknown_reply: { enabled: bool(unknown.enabled, d.unknown_reply.enabled), text: str(unknown.text, d.unknown_reply.text) },
        admin_numbers: list(r.admin_numbers),
    };
};
