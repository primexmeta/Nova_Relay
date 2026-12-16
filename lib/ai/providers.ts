import Anthropic from "@anthropic-ai/sdk"
import OpenAI from "openai"

// Talks to the providers in catalog.ts. Anthropic goes through its own SDK; the rest speak the OpenAI chat API, so one
// adapter serves them all (Gemini, OpenRouter, Ollama, Groq and so on expose it). Server-only.

import { PROVIDERS, PROVIDER_TYPES, providerInfo, type ProviderType } from "./catalog"
export { PROVIDERS, PROVIDER_TYPES, providerInfo }

export type ConnectionData = { apiKey?: string; baseUrl?: string }
export type Model = { id: string; name: string }

/** One tool the model answers through (extraction, classification, flow building). JSON Schema input. */
export type AiTool = { name: string; description?: string; input_schema: object }

export type ChatRequest = {
    model: string
    /** a string, or parts where `cache: true` marks the end of a stable prefix worth caching (Anthropic) */
    system: string | { text: string; cache?: boolean }[]
    messages: { role: "user" | "assistant"; content: string }[]
    maxTokens: number
    /** when set, the answer comes back as this tool's input */
    tool?: AiTool
    /** low = keep latency and cost down where the model has an effort setting */
    effort?: "low"
}

export type ChatResult = {
    text: string
    toolInput: unknown | null
    usage: { input_tokens: number; output_tokens: number }
    /** the model declined (Anthropic refusal, OpenAI content filter) */
    refused: boolean
    stopReason: string | null
    raw: unknown
}

/** One tool call the model asked for. */
export type AgentCall = { id: string; name: string; input: Record<string, unknown> }

/** A turn of a tool-using conversation (the AI assistant). `raw` keeps the provider's own reply so it can be sent back
 *  unchanged (Claude's thinking blocks must be). */
export type AgentMessage =
    | { role: "user"; text: string }
    | { role: "assistant"; text: string; calls: AgentCall[]; raw?: unknown }
    | { role: "tool"; results: { id: string; content: string; isError?: boolean }[] }

export type AgentRequest = { model: string; system: string; messages: AgentMessage[]; tools: AiTool[]; maxTokens: number }

export type AgentResult = {
    text: string
    calls: AgentCall[]
    usage: { input_tokens: number; output_tokens: number }
    refused: boolean
    stopReason: string | null
    raw: unknown
}

export interface Provider {
    chat(r: ChatRequest): Promise<ChatResult>
    /** one step of a conversation where the model may call any of `tools`; the caller runs them and calls again */
    converse(r: AgentRequest): Promise<AgentResult>
    listModels(): Promise<Model[]>
}

/** Older Claude models reject the effort setting. */
const claudeTakesEffort = (model: string) =>
    !/claude-(3|haiku-4|sonnet-4-5|sonnet-4(-0)?(-\d{8})?$|opus-4-1|opus-4(-0)?(-\d{8})?$)/.test(model)

/** Turns an SDK error into one plain sentence for the dashboard and the logs. */
export const explainError = (e: unknown, label: string): string => {
    const status = (e as { status?: number })?.status
    if (status === 401) return `${label} rejected this key. Check it was copied in full and is not revoked.`
    if (status === 403) return `${label} refused: this key is not allowed to do that.`
    if (status === 404) return `${label} answered 404: check the model name or the base URL.`
    if (status === 429) return `${label} is rate limiting or the account is out of credit.`
    if (e instanceof Anthropic.APIConnectionError || e instanceof OpenAI.APIConnectionError) return `Could not reach ${label}. Check the address and the internet connection.`
    if (typeof status === "number") return `${label} answered ${status}: ${(e as Error).message}`
    return e instanceof Error ? e.message : String(e)
}

class AnthropicProvider implements Provider {
    private client: Anthropic
    constructor(apiKey: string) {
        this.client = new Anthropic({ apiKey })
    }
    async chat(r: ChatRequest): Promise<ChatResult> {
        // No forced tool_choice and no thinking setting: the newest Claude models reject both.
        const parts = typeof r.system === "string" ? [{ text: r.system }] : r.system
        if (r.tool) parts.push({ text: `Always answer by calling the ${r.tool.name} tool exactly once.` })
        const system: Anthropic.TextBlockParam[] = parts.map((p) => ({ type: "text", text: p.text, ...(p.cache ? { cache_control: { type: "ephemeral" as const } } : {}) }))
        const res = await this.client.messages.create({
            model: r.model,
            max_tokens: r.maxTokens,
            ...(r.effort && claudeTakesEffort(r.model) ? { output_config: { effort: r.effort } } : {}),
            system,
            messages: r.messages,
            ...(r.tool ? { tools: [r.tool as Anthropic.Tool], tool_choice: { type: "auto" as const } } : {}),
        })
        const use = r.tool ? res.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === r.tool!.name) : undefined
        return {
            text: res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim(),
            toolInput: use?.input ?? null,
            usage: { input_tokens: res.usage.input_tokens, output_tokens: res.usage.output_tokens },
            refused: res.stop_reason === "refusal",
            stopReason: res.stop_reason,
            raw: res,
        }
    }
    async converse(r: AgentRequest): Promise<AgentResult> {
        const messages: Anthropic.MessageParam[] = []
        const add = (role: "user" | "assistant", content: Anthropic.ContentBlockParam[]) => {
            const last = messages[messages.length - 1]
            // roles must alternate: tool results followed by a new question share one user turn
            if (last && last.role === role && Array.isArray(last.content)) last.content.push(...content)
            else messages.push({ role, content })
        }
        for (const m of r.messages) {
            if (m.role === "user") add("user", [{ type: "text", text: m.text }])
            else if (m.role === "tool") add("user", m.results.map((x) => ({ type: "tool_result" as const, tool_use_id: x.id, content: x.content, ...(x.isError ? { is_error: true } : {}) })))
            else if (Array.isArray(m.raw)) add("assistant", m.raw as Anthropic.ContentBlockParam[])
            else add("assistant", [
                ...(m.text ? [{ type: "text" as const, text: m.text }] : []),
                ...m.calls.map((c) => ({ type: "tool_use" as const, id: c.id, name: c.name, input: c.input })),
            ])
        }
        const tools: Anthropic.Tool[] = r.tools.map((t, i) => ({
            name: t.name, description: t.description, input_schema: t.input_schema as Anthropic.Tool.InputSchema,
            // the tools and the system prompt are the same on every step: cache them
            ...(i === r.tools.length - 1 ? { cache_control: { type: "ephemeral" as const } } : {}),
        }))
        const res = await this.client.messages.create({
            model: r.model,
            max_tokens: r.maxTokens,
            system: [{ type: "text", text: r.system, cache_control: { type: "ephemeral" } }],
            messages,
            tools,
        })
        return {
            text: res.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim(),
            calls: res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use").map((b) => ({ id: b.id, name: b.name, input: (b.input ?? {}) as Record<string, unknown> })),
            usage: { input_tokens: res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0), output_tokens: res.usage.output_tokens },
            refused: res.stop_reason === "refusal",
            stopReason: res.stop_reason,
            // sent back as is on the next step (thinking blocks included)
            raw: res.content,
        }
    }
    async listModels(): Promise<Model[]> {
        const out: Model[] = []
        for await (const m of this.client.models.list()) out.push({ id: m.id, name: m.display_name })
        return out
    }
}

class OpenAiStyleProvider implements Provider {
    private client: OpenAI
    constructor(private type: ProviderType, baseURL: string, apiKey: string | undefined) {
        // Ollama and local servers take any key; the SDK insists on one being set.
        this.client = new OpenAI({ baseURL, apiKey: apiKey || "not-needed" })
    }
    async chat(r: ChatRequest): Promise<ChatResult> {
        let system = typeof r.system === "string" ? r.system : r.system.map((p) => p.text).join("\n\n")
        // Local servers (Ollama, LM Studio) do not enforce tool_choice and small models skip tools, so say it in words
        // too; the text-JSON fallback below picks up a model that answers with the JSON instead.
        if (r.tool) system += `\n\nAnswer by calling the ${r.tool.name} tool. If you cannot call tools, reply with only one JSON object for its arguments, matching this schema: ${JSON.stringify(r.tool.input_schema)}`
        const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: "system", content: system }, ...r.messages]
        const res = await this.client.chat.completions.create({
            model: r.model,
            messages,
            // OpenAI's own API wants max_completion_tokens (its reasoning models reject max_tokens); others take max_tokens
            ...(this.type === "openai" ? { max_completion_tokens: r.maxTokens } : { max_tokens: r.maxTokens }),
            ...(r.tool
                ? {
                    tools: [{ type: "function" as const, function: { name: r.tool.name, description: r.tool.description, parameters: r.tool.input_schema as Record<string, unknown> } }],
                    tool_choice: { type: "function" as const, function: { name: r.tool.name } },
                }
                : {}),
        })
        const choice = res.choices[0]
        const call = choice?.message?.tool_calls?.find((c) => c.type === "function" && c.function.name === r.tool?.name)
        let toolInput: unknown = null
        if (call && call.type === "function") {
            try {
                toolInput = JSON.parse(call.function.arguments || "{}")
            } catch {
                toolInput = null
            }
        }
        // Some local models ignore tools and write the JSON as text: accept that too.
        const text = (choice?.message?.content ?? "").trim()
        if (r.tool && toolInput === null && text) {
            const m = text.match(/\{[\s\S]*\}/)
            if (m) try { toolInput = JSON.parse(m[0]) } catch { /* not JSON */ }
        }
        return {
            text,
            toolInput,
            usage: { input_tokens: res.usage?.prompt_tokens ?? 0, output_tokens: res.usage?.completion_tokens ?? 0 },
            refused: choice?.finish_reason === "content_filter",
            stopReason: choice?.finish_reason ?? null,
            raw: res,
        }
    }
    async converse(r: AgentRequest): Promise<AgentResult> {
        const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [{ role: "system", content: r.system }]
        for (const m of r.messages) {
            if (m.role === "user") messages.push({ role: "user", content: m.text })
            else if (m.role === "tool") for (const x of m.results) messages.push({ role: "tool", tool_call_id: x.id, content: x.content })
            else messages.push({
                role: "assistant",
                content: m.text || null,
                ...(m.calls.length ? { tool_calls: m.calls.map((c) => ({ id: c.id, type: "function" as const, function: { name: c.name, arguments: JSON.stringify(c.input) } })) } : {}),
            })
        }
        const res = await this.client.chat.completions.create({
            model: r.model,
            messages,
            ...(this.type === "openai" ? { max_completion_tokens: r.maxTokens } : { max_tokens: r.maxTokens }),
            tools: r.tools.map((t) => ({ type: "function" as const, function: { name: t.name, description: t.description, parameters: t.input_schema as Record<string, unknown> } })),
        })
        const choice = res.choices[0]
        const calls: AgentCall[] = []
        for (const c of choice?.message?.tool_calls ?? []) {
            if (c.type !== "function") continue
            let input: Record<string, unknown> = {}
            try { input = JSON.parse(c.function.arguments || "{}") } catch { /* broken arguments: the tool reports what is missing */ }
            calls.push({ id: c.id, name: c.function.name, input })
        }
        return {
            text: (choice?.message?.content ?? "").trim(),
            calls,
            usage: { input_tokens: res.usage?.prompt_tokens ?? 0, output_tokens: res.usage?.completion_tokens ?? 0 },
            refused: choice?.finish_reason === "content_filter",
            stopReason: choice?.finish_reason ?? null,
            raw: res,
        }
    }
    async listModels(): Promise<Model[]> {
        const out: Model[] = []
        for await (const m of this.client.models.list()) {
            const name = (m as { name?: string; display_name?: string }).name || (m as { display_name?: string }).display_name || m.id
            out.push({ id: m.id.replace(/^models\//, ""), name: name.replace(/^models\//, "") })
        }
        return out.sort((a, b) => a.name.localeCompare(b.name))
    }
}

const trimUrl = (u: string) => u.trim().replace(/\/+$/, "")

/** A client for one saved connection. Throws when a required field is missing. */
export const makeProvider = (type: string, data: ConnectionData): Provider => {
    const info = providerInfo(type)
    if (!info) throw new Error(`Unknown provider ${type}`)
    if (type === "anthropic") {
        if (!data.apiKey) throw new Error("API key missing")
        return new AnthropicProvider(data.apiKey)
    }
    let base = info.baseUrl ?? (data.baseUrl ? trimUrl(data.baseUrl) : "")
    if (!base) throw new Error("Base URL missing")
    if (type === "ollama" && !/\/v1$/.test(base)) base += "/v1"
    if (info.fields.some((f) => f.key === "apiKey" && f.required) && !data.apiKey) throw new Error("API key missing")
    return new OpenAiStyleProvider(type as ProviderType, base, data.apiKey)
}
