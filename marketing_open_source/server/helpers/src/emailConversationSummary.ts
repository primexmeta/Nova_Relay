import Anthropic from "@anthropic-ai/sdk";
import { recordAiUsage } from "../../automations/lib/aiUsage";
import { env, log } from "../../config";
import { getEmailConversationSummary, upsertEmailConversationSummary } from "../../supabase";

const SUMMARY_MODEL = env.anthropicModel;

export interface EmailForSummary {
    subject: string | null;
    text_content: string | null;
    received_at?: string | null;
}

/**
 * Scales the summary token budget based on total email count.
 *
 *  1  –  20 emails →  ~200 words  (350 tokens)
 *  21 –  60 emails →  ~400 words  (600 tokens)
 *  61 – 150 emails →  ~700 words  (1050 tokens)
 * 151 – 300 emails →  ~1100 words (1600 tokens)
 * 300+      emails →  ~1600 words (2400 tokens)
 */
const summaryMaxTokens = (emailCount: number): number => {
    if (emailCount <= 20)  return 350;
    if (emailCount <= 60)  return 600;
    if (emailCount <= 150) return 1050;
    if (emailCount <= 300) return 1600;
    return 2400;
};

const SUMMARY_FORMAT = `
Use this exact structure (include all section headers even if a section has no data yet):

## Contact Profile
Who the contact is: name, role, company, location, language preference — anything stable learned from the email thread.

## Topics & History
Key subjects discussed over the lifetime of the email thread, grouped by theme. Preserve important older topics even as new ones are added.

## Decisions & Outcomes
Confirmed decisions, agreements, purchases, bookings, or anything resolved. Include approximate timeframe if known.

## Open Items
Unresolved questions, pending actions, things the contact is waiting for, or issues raised but not yet closed.

## Current State
A 2-3 sentence description of where the email thread stands right now and what the contact most recently asked or discussed.
`.trim();

const buildSummaryPrompt = (
    existingSummary: string | null,
    emails: EmailForSummary[],
    totalEmailCount: number
): string => {
    const wordBudget = Math.round(summaryMaxTokens(totalEmailCount) * 0.67);

    // Format emails oldest → newest, truncate body to keep prompt manageable
    const emailBlock = emails
        .map((e, i) =>
            `[Email ${i + 1}] Subject: ${e.subject ?? "(no subject)"}\n${(e.text_content ?? "").slice(0, 1000)}`
        )
        .join("\n---\n");

    if (!existingSummary) {
        return (
            "You are a conversation memory system for an email-based business account. " +
            "Analyse the email thread below and produce a structured summary. " +
            `Target length: ~${wordBudget} words. ` +
            "This summary will be stored and used as context for future AI auto-replies, " +
            "so accuracy and completeness matter more than brevity.\n\n" +
            SUMMARY_FORMAT + "\n\n" +
            "EMAIL THREAD (oldest → newest):\n" + emailBlock
        );
    }

    return (
        "You are a conversation memory system for an email-based business account. " +
        "You have a structured summary of an ongoing email thread. " +
        "New emails have arrived — update the summary to incorporate them. " +
        `Target length: ~${wordBudget} words. ` +
        "IMPORTANT: Do NOT discard older information from Contact Profile, Topics & History, " +
        "or Decisions & Outcomes unless it has been explicitly superseded. " +
        "Only Current State and Open Items should reflect the latest emails prominently.\n\n" +
        SUMMARY_FORMAT + "\n\n" +
        "EXISTING SUMMARY:\n" + existingSummary + "\n\n" +
        "NEW EMAILS TO INCORPORATE (oldest → newest):\n" + emailBlock
    );
};

/**
 * Returns the stored email conversation summary for a contact (or null if none).
 * Lightweight — just a DB read.
 */
export const fetchEmailConversationSummary = async (
    contactEmail: string
): Promise<string | null> => {
    const row = await getEmailConversationSummary(contactEmail);
    return row?.summary ?? null;
};

/**
 * Generates (or updates) the email conversation summary for a contact using Claude,
 * then persists it to DB. Designed to be called **fire-and-forget** after sending
 * the AI reply so it never blocks the main response path.
 *
 * @param contactEmail  - Sender's email address
 * @param emails        - Recent emails from this sender (newest first, as returned by getEmailsBySender)
 */
export const refreshEmailConversationSummary = async (
    contactEmail: string,
    emails: EmailForSummary[]
): Promise<void> => {
    if (emails.length === 0) return;

    const apiKey = env.anthropicApiKey;
    if (!apiKey) return;

    try {
        const existing = await getEmailConversationSummary(contactEmail);

        // Skip if already summarised this exact batch
        if (existing && existing.email_count >= emails.length) return;

        const totalCount = Math.max(existing?.email_count ?? 0, emails.length);
        const maxTokens = summaryMaxTokens(totalCount);

        // Reverse to oldest-first for the prompt
        const orderedEmails = [...emails].reverse();

        const client = new Anthropic({ apiKey });
        const prompt = buildSummaryPrompt(existing?.summary ?? null, orderedEmails, totalCount);

        const startedAt = Date.now();
        const response = await client.messages.create({
            model: SUMMARY_MODEL,
            max_tokens: maxTokens,
            messages: [{ role: "user", content: prompt }],
        });
        recordAiUsage({ feature: "email_summary", model: SUMMARY_MODEL, usage: response.usage, contact: contactEmail, platform: "email", startedAt });

        const textBlock = response.content.find((b) => b.type === "text");
        if (!textBlock || textBlock.type !== "text") return;

        await upsertEmailConversationSummary(contactEmail, textBlock.text.trim(), totalCount);
        log.info(`[EmailSummary] Updated summary for ${contactEmail} (${totalCount} emails)`);
    } catch (error) {
        log.error(
            `[EmailSummary] Failed to refresh summary for ${contactEmail}: ` +
            (error instanceof Error ? error.message : String(error))
        );
    }
};
