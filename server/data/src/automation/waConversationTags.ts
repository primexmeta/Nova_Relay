import { db } from "../../../config";
import { log } from "../../../config";

export type Sentiment = "positive" | "neutral" | "negative";
export type Intent = "sales" | "support" | "complaint" | "other";

export interface ConversationTag {
    id: string;
    chat_id: string;
    contact_name: string | null;
    sentiment: Sentiment | null;
    intent: Intent | null;
    last_message: string | null;
    message_count: number;
    created_at: string;
    updated_at: string;
}

/** Latest classification always wins -- a conversation's mood/intent can change message to message. */
export const upsertConversationTag = async (
    chatId: string,
    contactName: string | null,
    sentiment: Sentiment,
    intent: Intent,
    lastMessage: string
): Promise<void> => {
    try {
        const { data: existing } = await db.from("wa_conversation_tags").select("message_count").eq("chat_id", chatId).maybeSingle();
        const { error } = await db.from("wa_conversation_tags").upsert(
            {
                chat_id: chatId,
                contact_name: contactName,
                sentiment,
                intent,
                last_message: lastMessage.slice(0, 500),
                message_count: (existing?.message_count ?? 0) + 1,
                updated_at: new Date().toISOString(),
            },
            { onConflict: "chat_id" }
        );
        if (error) log.error(`Failed to upsert wa_conversation_tags for ${chatId}: ${error.message}`);
    } catch (err) {
        log.error(`Unexpected error in upsertConversationTag: ${err instanceof Error ? err.message : String(err)}`);
    }
};
