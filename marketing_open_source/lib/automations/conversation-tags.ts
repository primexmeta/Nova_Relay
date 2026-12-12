// Mirror of apps/worker/src/automations/conversation-tags/config.ts.

export type ConversationTagsConfig = {
    business_context: string
    excluded_numbers: string[]
}

export const DEFAULT_CONVERSATION_TAGS_CONFIG: ConversationTagsConfig = {
    business_context: "",
    excluded_numbers: [],
}

export function withConversationTagsDefaults(raw: unknown): ConversationTagsConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ConversationTagsConfig>
    return { ...DEFAULT_CONVERSATION_TAGS_CONFIG, ...r }
}

export type Sentiment = "positive" | "neutral" | "negative"
export type Intent = "sales" | "support" | "complaint" | "other"

export type ConversationTag = {
    id: string
    chat_id: string
    contact_name: string | null
    sentiment: Sentiment | null
    intent: Intent | null
    last_message: string | null
    message_count: number
    created_at: string
    updated_at: string
}
