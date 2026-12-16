// Mirror of server/automations/commands/config.ts + worker responses.

export type CommandAction = "reply" | "flow" | "faq" | "ai"
export type CommandWhere = "dm" | "group" | "both"
export type StepType = "message" | "question" | "condition" | "action" | "end"
export type InputType = "text" | "number" | "phone" | "email" | "options"
export type CondOp = "equals" | "not_equals" | "contains" | "gt" | "lt" | "is_set"

export type FlowStep = {
    id: string
    type: StepType
    text: string
    var: string
    input: InputType
    options: string[]
    min: number | null
    max: number | null
    error_text: string
    cond_var: string
    op: CondOp
    value: string
    then_go: string
    else_go: string
    save: boolean
    notify: { enabled: boolean; number: string; text: string }
    webhook: { enabled: boolean; url: string }
}

export type Command = {
    id: string
    name: string
    aliases: string[]
    description: string
    enabled: boolean
    where: CommandWhere
    admins_only: boolean
    action: CommandAction
    reply_text: string
    media_url: string
    steps: FlowStep[]
}

export type CommandsConfig = {
    prefix: string
    commands: Command[]
    help: { enabled: boolean; title: string }
    cancel_word: string
    timeout_minutes: number
    max_retries: number
    unknown_reply: { enabled: boolean; text: string }
    admin_numbers: string[]
}

export const MAX_COMMANDS = 50
export const MAX_STEPS = 40
export const RESERVED = ["help", "cancel"]

export const DEFAULT_COMMANDS_CONFIG: CommandsConfig = {
    prefix: "/",
    commands: [],
    help: { enabled: true, title: "📋 *Available commands*" },
    cancel_word: "cancel",
    timeout_minutes: 30,
    max_retries: 3,
    unknown_reply: { enabled: true, text: "🤔 I don't know that command. Send {{prefix}}help to see all commands." },
    admin_numbers: [],
}

const asObj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {})
const asList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [])

/** One step with every field present, so a partial step (API / MCP) can be checked and saved. */
function withStepDefaults(raw: unknown, i: number): FlowStep {
    const r = asObj(raw)
    const type = (["message", "question", "condition", "action", "end"] as const).find((t) => t === r.type) ?? "message"
    const base = newStep(type, i + 1)
    return {
        ...base,
        ...(r as Partial<FlowStep>),
        id: typeof r.id === "string" && r.id.trim() ? r.id : `s${i + 1}`,
        type,
        text: typeof r.text === "string" ? r.text : base.text,
        var: typeof r.var === "string" ? r.var : base.var,
        cond_var: typeof r.cond_var === "string" ? r.cond_var : "",
        then_go: typeof r.then_go === "string" && r.then_go ? r.then_go : "next",
        else_go: typeof r.else_go === "string" && r.else_go ? r.else_go : "next",
        options: asList(r.options),
        notify: { ...base.notify, ...asObj(r.notify) } as FlowStep["notify"],
        webhook: { ...base.webhook, ...asObj(r.webhook) } as FlowStep["webhook"],
    }
}

/** One command with every field present (the editor always sends them all; the API and MCP may not). */
function withCommandDefaults(raw: unknown, i: number): Command {
    const r = asObj(raw)
    const base: Command = {
        id: `cmd${i + 1}`, name: "", aliases: [], description: "", enabled: true, where: "dm", admins_only: false,
        action: "reply", reply_text: "", media_url: "", steps: [],
    }
    return {
        ...base,
        ...(r as Partial<Command>),
        id: typeof r.id === "string" && r.id.trim() ? r.id : base.id,
        name: typeof r.name === "string" ? r.name : "",
        description: typeof r.description === "string" ? r.description : "",
        reply_text: typeof r.reply_text === "string" ? r.reply_text : "",
        media_url: typeof r.media_url === "string" ? r.media_url.trim() : "",
        aliases: asList(r.aliases),
        steps: Array.isArray(r.steps) ? r.steps.map(withStepDefaults) : [],
    }
}

export function withCommandsDefaults(raw: unknown): CommandsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<CommandsConfig>
    const d = DEFAULT_COMMANDS_CONFIG
    return {
        ...d,
        ...r,
        prefix: typeof r.prefix === "string" ? r.prefix : d.prefix,
        cancel_word: typeof r.cancel_word === "string" ? r.cancel_word : d.cancel_word,
        admin_numbers: asList(r.admin_numbers),
        commands: Array.isArray(r.commands) ? r.commands.map(withCommandDefaults) : [],
        help: { ...d.help, ...(r.help ?? {}) },
        unknown_reply: { ...d.unknown_reply, ...(r.unknown_reply ?? {}) },
    }
}

export const slug = (s: string) => s.trim().toLowerCase().replace(/^[/!#.]+/, "").replace(/[^a-z0-9_-]/g, "").slice(0, 32)

const uid = () => Math.random().toString(36).slice(2, 10)

export function newStep(type: StepType, n: number): FlowStep {
    return {
        id: uid(),
        type,
        text: type === "question" ? "" : type === "end" ? "✅ Thank you!" : "",
        var: `answer${n}`,
        input: "text",
        options: [],
        min: null,
        max: null,
        error_text: "",
        cond_var: "",
        op: "equals",
        value: "",
        then_go: "next",
        else_go: "next",
        save: true,
        notify: { enabled: false, number: "", text: "" },
        webhook: { enabled: false, url: "" },
    }
}

export function newCommand(): Command {
    return {
        id: uid(), name: "", aliases: [], description: "", enabled: true, where: "dm", admins_only: false,
        action: "reply", reply_text: "", media_url: "", steps: [],
    }
}

/** A ready-made /order flow so users see what a flow looks like. */
export function sampleOrderCommand(): Command {
    const q1 = { ...newStep("question", 1), text: "What would you like to order?", var: "item", input: "options" as const, options: ["Product A", "Product B", "Product C"] }
    const q2 = { ...newStep("question", 2), text: "How many?", var: "qty", input: "number" as const, min: 1, max: 100 }
    const q3 = { ...newStep("question", 3), text: "Please send your delivery address 📍", var: "address" }
    const save = { ...newStep("action", 4), save: true }
    const end = { ...newStep("end", 5), text: "🎉 Order *#{{order_id}}* received!\n{{qty}} × {{item}}\nDelivery to: {{address}}\n\nWe'll confirm shortly." }
    return {
        ...newCommand(), name: "order", description: "Place an order", action: "flow",
        steps: [{ ...newStep("message", 0), text: "Hi {{name}}! Let's take your order 🛒" }, q1, q2, q3, save, end],
    }
}

export const ACTION_LABEL: Record<CommandAction, string> = { reply: "Reply", flow: "Step flow", faq: "Open FAQ menu", ai: "AI answer" }
export const STEP_LABEL: Record<StepType, string> = { message: "Send message", question: "Ask a question", condition: "Condition", action: "Save / notify", end: "End" }

export type CommandOutput = { type: "text"; text: string } | { type: "media"; url: string; caption: string }
export type CommandSession = { command_id: string; step: number; vars: Record<string, string>; retries: number; updated_at: number }

export type CommandPreview = {
    handled: boolean
    event: string | null
    outputs: CommandOutput[]
    session: CommandSession | null
    notes: string[]
}

export type Submission = {
    id: string
    ref: string
    source: string
    chat_id: string
    contact_id: string
    contact_name: string | null
    data: Record<string, string>
    created_at: string
}
