// Every AI provider the owner can connect, like n8n's credential types. Safe to import in the browser: no SDKs.

export type ProviderType =
    | "anthropic" | "openai" | "gemini" | "openrouter" | "groq" | "mistral" | "deepseek" | "xai" | "ollama" | "openai_compatible"

export type ProviderField = { key: "apiKey" | "baseUrl"; label: string; secret: boolean; required: boolean; placeholder?: string; help?: string }

export type ProviderInfo = {
    type: ProviderType
    label: string
    blurb: string
    /** where to get a key */
    keyUrl?: string
    /** fixed endpoint for OpenAI-style providers; null = the owner types one */
    baseUrl?: string | null
    fields: ProviderField[]
    /** a model suggestion for each role, used when the connection is first picked */
    suggest?: { main: string; fast: string }
}

const key = (placeholder: string): ProviderField => ({ key: "apiKey", label: "API key", secret: true, required: true, placeholder })

export const PROVIDERS: ProviderInfo[] = [
    { type: "anthropic", label: "Anthropic (Claude)", blurb: "Claude models", keyUrl: "https://platform.claude.com/settings/keys",
        fields: [key("sk-ant-…")], suggest: { main: "claude-opus-5-5", fast: "claude-haiku-5-5" } },
    { type: "openai", label: "OpenAI", blurb: "GPT models", keyUrl: "https://platform.openai.com/api-keys", baseUrl: "https://api.openai.com/v1",
        fields: [key("sk-…")] },
    { type: "gemini", label: "Google Gemini", blurb: "Gemini models", keyUrl: "https://aistudio.google.com/apikey",
        baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", fields: [key("AIza…")] },
    { type: "openrouter", label: "OpenRouter", blurb: "Hundreds of models with one key", keyUrl: "https://openrouter.ai/keys",
        baseUrl: "https://openrouter.ai/api/v1", fields: [key("sk-or-…")] },
    { type: "groq", label: "Groq", blurb: "Fast open models", keyUrl: "https://console.groq.com/keys", baseUrl: "https://api.groq.com/openai/v1",
        fields: [key("gsk_…")] },
    { type: "mistral", label: "Mistral AI", blurb: "Mistral models", keyUrl: "https://console.mistral.ai/api-keys", baseUrl: "https://api.mistral.ai/v1",
        fields: [key("API key")] },
    { type: "deepseek", label: "DeepSeek", blurb: "DeepSeek models", keyUrl: "https://platform.deepseek.com/api_keys", baseUrl: "https://api.deepseek.com/v1",
        fields: [key("sk-…")] },
    { type: "xai", label: "xAI (Grok)", blurb: "Grok models", keyUrl: "https://console.x.ai", baseUrl: "https://api.x.ai/v1", fields: [key("xai-…")] },
    { type: "ollama", label: "Ollama", blurb: "Models running on your own machine, no key", baseUrl: null,
        fields: [{ key: "baseUrl", label: "Ollama URL", secret: false, required: true, placeholder: "http://localhost:11434", help: "Where Ollama runs. From Docker use http://host.docker.internal:11434" }] },
    { type: "openai_compatible", label: "Other (OpenAI-compatible)", blurb: "LM Studio, vLLM, Together, any server with the OpenAI API", baseUrl: null,
        fields: [
            { key: "baseUrl", label: "Base URL", secret: false, required: true, placeholder: "https://example.com/v1", help: "The address that ends before /chat/completions" },
            { key: "apiKey", label: "API key", secret: true, required: false, placeholder: "Leave empty if the server needs none" },
        ] },
]

export const PROVIDER_TYPES = PROVIDERS.map((p) => p.type)
export const providerInfo = (t: string) => PROVIDERS.find((p) => p.type === t)

