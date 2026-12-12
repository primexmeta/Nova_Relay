import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../../automations/lib/aiUsage";
import { env, log } from "../../config";
import { getConversationSummary, upsertConversationSummary } from "../../supabase";
import type { ChatHistoryMessage } from "./chatHistory";

const SUMMARY_MODEL = env.anthropicModel;

/**
 * Scales the summary token budget based on total message count.
 * The summary should grow proportionally — a 2-year conversation needs
 * far more space than a brand-new one.
 *
 *  1  –  50 msgs  →  ~200 words  (350 tokens)   — just getting started
 *  51 – 150 msgs  →  ~400 words  (600 tokens)   — established contact
 * 151 – 400 msgs  →  ~700 words  (1050 tokens)  — long-term customer
 * 401 – 800 msgs  →  ~1100 words (1600 tokens)  — heavy history
 * 800+      msgs  →  ~1600 words (2400 tokens)  — years of context
 */
const summaryMaxTokens = (messageCount: number): number => {
    if (messageCount <= 50)  return 350;
    if (messageCount <= 150) return 600;
    if (messageCount <= 400) return 1050;
    if (messageCount <= 800) return 1600;
    return 2400;
};

/**
 * Structured summary format used across create and update prompts.
 * Sections ensure older stable facts are never pushed out by new messages.
 */
const SUMMARY_FORMAT = `
Use this exact structure (include all section headers even if a section has no data yet):

## Contact Profile
Who the contact is: name, role, company, location, language preference — anything stable that has been learned.

## Topics & History
Key subjects discussed over the lifetime of the conversation, grouped by theme. Preserve important older topics even as new ones are added.

## Decisions & Outcomes
Confirmed decisions, agreements, purchases, bookings, or anything resolved. Include approximate timeframe if known.

## Open Items
Unresolved questions, pending actions, things the contact is waiting for, or issues raised but not yet closed.

## Current State
A 2-3 sentence description of where the conversation stands right now and what the contact most recently asked or discussed.
`.trim();

/**
 * Builds the summary prompt.
 * - First time (no existing summary): create from the full message window.
 * - Subsequent times: update the existing structured summary with new messages only.
 */
const buildSummaryPrompt = (
    existingSummary: string | null,
    messages: ChatHistoryMessage[],
    totalMessageCount: number
): string => {
    const wordBudget = Math.round(summaryMaxTokens(totalMessageCount) * 0.67); // tokens → approx words
    const msgBlock = messages
        .map((m) => `[${m.fromMe ? "US" : "CONTACT"}] ${m.body ?? "(media)"}`)
        .join("\n");

    if (!existingSummary) {
        return (
            "You are a conversation memory system for a WhatsApp business account. " +
            "Analyse the conversation below and produce a structured summary. " +
            `Target length: ~${wordBudget} words. ` +
            "This summary will be stored and used as context for future AI replies, " +
            "so accuracy and completeness matter more than brevity.\n\n" +
            SUMMARY_FORMAT + "\n\n" +
            "CONVERSATION:\n" + msgBlock
        );
    }

    return (
        "You are a conversation memory system for a WhatsApp business account. " +
        "You have a structured summary of an ongoing conversation. " +
        "New messages have arrived — update the summary to incorporate them. " +
        `Target length: ~${wordBudget} words. ` +
        "IMPORTANT: Do NOT discard older information from Contact Profile, Topics & History, " +
        "or Decisions & Outcomes unless it has been explicitly superseded. " +
        "Only Current State and Open Items should reflect the latest messages prominently.\n\n" +
        SUMMARY_FORMAT + "\n\n" +
        "EXISTING SUMMARY:\n" + existingSummary + "\n\n" +
        "NEW MESSAGES TO INCORPORATE:\n" + msgBlock
    );
};

/**
 * Fetches the stored summary for a contact and returns it (or null if none).
 * Lightweight — just a DB read.
 */
export const fetchConversationSummary = async (
    contactNumber: string
): Promise<string | null> => {
    const row = await getConversationSummary(contactNumber);
    return row?.summary ?? null;
};

/**
 * Generates (or updates) the conversation summary for a contact using Claude,
 * then persists it to DB.  This is designed to be called **fire-and-forget**
 * after sending the AI reply so it never blocks the main response path.
 *
 * @param contactNumber  - Contact's WA number (e.g. "919876543210@c.us")
 * @param messages       - The full message window that was used for the AI reply
 */
export const refreshConversationSummary = async (
    contactNumber: string,
    messages: ChatHistoryMessage[]
): Promise<void> => {
    if (messages.length === 0) return;

    const apiKey = env.anthropicApiKey;
    if (!apiKey) return; // silently skip — don't spam logs, AI key not set

    try {
        const existing = await getConversationSummary(contactNumber);

        // Skip if summary is already up to date (same or more messages counted)
        if (existing && existing.message_count >= messages.length) return;

        // Total known message count: existing tally + new batch (capped for budget purposes)
        const totalCount = Math.max(existing?.message_count ?? 0, messages.length);
        const maxTokens = summaryMaxTokens(totalCount);

        const client = new Anthropic({ apiKey });
        const prompt = buildSummaryPrompt(existing?.summary ?? null, messages, totalCount);

        const startedAt = Date.now();
        const response = await client.messages.create({
            model: SUMMARY_MODEL,
            max_tokens: maxTokens,
            messages: [{ role: "user", content: prompt }],
        });
        recordAiUsage({ feature: "wa_summary", model: SUMMARY_MODEL, usage: response.usage, contact: contactNumber, platform: "whatsapp", startedAt });

        const textBlock = response.content.find((b) => b.type === "text");
        if (!textBlock || textBlock.type !== "text") return;

        await upsertConversationSummary(contactNumber, textBlock.text.trim(), messages.length);
        log.info(`[Summary] Updated summary for ${contactNumber} (${messages.length} msgs)`);
    } catch (error) {
        log.error(
            `[Summary] Failed to refresh summary for ${contactNumber}: ` +
            (error instanceof Error ? error.message : String(error))
        );
    }
};
