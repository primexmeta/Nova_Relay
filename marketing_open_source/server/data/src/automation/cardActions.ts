// What only the running worker can do for a card: status, previews, tests, and the "now" buttons that really
// send on WhatsApp. Shared by /v1/automations/* and the automation MCP server. Server-only (needs the WhatsApp client).
// The dashboard reaches these through /v1/automations over loopback.
//
// Every function that takes `config` uses the card's saved config when it is left out.

import { getIsClientReady, getWhatsAppClient } from "../../../config";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { getAiFor } from "../../../../lib/ai/config";
import { previewPromptAutomation } from "../../../automations/prompt-based";
import { previewFaq } from "../../../automations/faq";
import { generateFlow } from "../../../automations/ai-builder";
import { getLeaderboards, previewInviteMessages, resetGroupInvites } from "../../../automations/invite-tracker";
import { previewScheduledActions, sendScheduledItemNow } from "../../../automations/scheduled-actions";
import { endGiveawayNow, previewGiveaways, rerollGiveaway } from "../../../automations/giveaway";
import { loadEngagement, postActivityNow, previewEngagement } from "../../../automations/engagement";
import { moderationGroupStatus, testModeration } from "../../../automations/moderation";
import { automodGroupStatus, testAutomod } from "../../../automations/automod";
import { listSubmissions, previewCommand } from "../../../automations/commands";
import { channelUnavailableMessage, senderForChannel, isChannel } from "../../../channels";
import { listAutomationCards, readAutomationRow } from "./cards";

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

const readyClient = () => (getIsClientReady() ? getWhatsAppClient() : null);

/** The given config, or the card's saved one. */
const configOr = async (key: string, config: unknown): Promise<ServiceResult<unknown>> => {
    if (config !== undefined && config !== null) {
        if (typeof config !== "object" || Array.isArray(config)) return errResult("invalid_input", "config must be an object");
        return okResult(config);
    }
    const row = await readAutomationRow(key);
    if (row.error !== undefined) return row;
    return okResult(row.data.config);
};

/** Runs fn; a thrown error becomes `code` with its message. */
const attempt = async <T>(fn: () => Promise<T> | T, code = "internal"): Promise<ServiceResult<T>> => {
    try {
        return okResult(await fn());
    } catch (e) {
        return errResult(code, message(e));
    }
};

const notConnected = () => errResult("not_ready", "WhatsApp is not connected");

// ─── Status ───────────────────────────────────────────────────────────────────

export type AutomationWorkerStatus = {
    worker: "online";
    whatsapp_ready: boolean;
    ai_configured: boolean;
    model: string | null;
    automations: Record<string, { enabled: boolean; channel: string }>;
};

/** Worker, WhatsApp and AI status, and every card's on/off state. */
export const getAutomationStatus = async (): Promise<ServiceResult<AutomationWorkerStatus>> => {
    const [cards, ai] = await Promise.all([listAutomationCards(), getAiFor("ai_reply")]);
    if (cards.error !== undefined) return cards;
    return okResult({
        worker: "online",
        whatsapp_ready: getIsClientReady(),
        ai_configured: !!ai,
        model: ai?.model ?? null,
        automations: Object.fromEntries(cards.data.map((c) => [c.key, { enabled: c.enabled, channel: c.channel }])),
    });
};

// ─── Previews (nothing is sent) ───────────────────────────────────────────────

export const PREVIEW_KEYS = ["prompt_based", "faq", "command_based", "invite_tracker", "scheduled_actions", "giveaway", "quiz_poll_challenge"] as const;
export type PreviewKey = (typeof PREVIEW_KEYS)[number];

export type PreviewInput = {
    config?: unknown;
    /** prompt_based: the conversation so far, last item the customer's new message */
    conversation?: Array<{ from: "customer" | "business"; text: string }>;
    /** faq and command_based: the session returned by the previous step */
    session?: unknown;
    /** faq: { type: "text", text } or { type: "vote", label } */
    input?: { type: "text"; text: string } | { type: "vote"; label: string };
    /** command_based: the message typed */
    text?: string;
    as_admin?: boolean;
    in_group?: boolean;
    test_number?: string;
    channel?: string;
};

export const previewPromptBased = async (p: PreviewInput): Promise<ServiceResult<unknown>> => {
    if (!Array.isArray(p.conversation) || p.conversation.length === 0) return errResult("invalid_input", "conversation must be a non-empty array");
    const cfg = await configOr("prompt_based", p.config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => previewPromptAutomation({ config: cfg.data, conversation: p.conversation!.slice(-20), test_number: p.test_number }));
};

export const previewFaqStep = async (p: PreviewInput): Promise<ServiceResult<unknown>> => {
    const input = p.input as { type?: string; text?: unknown; label?: unknown } | undefined;
    const valid = (input?.type === "text" && typeof input.text === "string") || (input?.type === "vote" && typeof input.label === "string");
    if (!valid) return errResult("invalid_input", "input must be { type: 'text', text } or { type: 'vote', label }");
    const cfg = await configOr("faq", p.config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => previewFaq({ config: cfg.data, session: (p.session ?? null) as never, input: p.input!, test_number: p.test_number }));
};

export const previewCommandStep = async (p: PreviewInput): Promise<ServiceResult<unknown>> => {
    if (typeof p.text !== "string" || !p.text.trim()) return errResult("invalid_input", "text is required");
    const cfg = await configOr("command_based", p.config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => previewCommand({ config: cfg.data, session: (p.session ?? null) as never, text: p.text!.slice(0, 2000), as_admin: p.as_admin, in_group: p.in_group }));
};

/** Preview any card that has one. Some previews call the AI model (prompt_based). */
export const previewCard = async (key: string, p: PreviewInput): Promise<ServiceResult<unknown>> => {
    switch (key) {
        case "prompt_based": return previewPromptBased(p);
        case "faq": return previewFaqStep(p);
        case "command_based": return previewCommandStep(p);
        case "invite_tracker": {
            const cfg = await configOr(key, p.config);
            if (cfg.error !== undefined) return cfg;
            return attempt(() => previewInviteMessages(cfg.data));
        }
        case "scheduled_actions": {
            const cfg = await configOr(key, p.config);
            if (cfg.error !== undefined) return cfg;
            return attempt(() => previewScheduledActions(cfg.data));
        }
        case "giveaway": {
            const cfg = await configOr(key, p.config);
            if (cfg.error !== undefined) return cfg;
            return attempt(() => previewGiveaways(cfg.data));
        }
        case "quiz_poll_challenge": {
            const cfg = await configOr(key, p.config);
            if (cfg.error !== undefined) return cfg;
            return attempt(() => previewEngagement(cfg.data, isChannel(p.channel) ? p.channel : undefined));
        }
        default:
            return errResult("invalid_input", `"${key}" has no preview. Cards with one: ${PREVIEW_KEYS.join(", ")}`);
    }
};

// ─── Moderation tests and status ──────────────────────────────────────────────

export const MODERATION_KEYS = ["automod", "hate_speech_prevention"] as const;

export type ModerationTestInput = { text?: string; type?: string; forwarded?: boolean; frequent?: boolean; times?: number };

/** Would this message be acted on? Nothing is deleted. hate_speech_prevention may call the AI model. */
export const testModerationCard = async (key: string, config: unknown, input: ModerationTestInput): Promise<ServiceResult<unknown>> => {
    if (key === "hate_speech_prevention") {
        if (typeof input.text !== "string" || !input.text.trim()) return errResult("invalid_input", "text is required");
        const cfg = await configOr(key, config);
        if (cfg.error !== undefined) return cfg;
        return attempt(() => testModeration(cfg.data, input.text!.slice(0, 4000)));
    }
    if (key === "automod") {
        if (!String(input.text ?? "").trim() && (!input.type || input.type === "chat")) return errResult("invalid_input", "text or a media type is required");
        const cfg = await configOr(key, config);
        if (cfg.error !== undefined) return cfg;
        return attempt(() => testAutomod(cfg.data, input as never));
    }
    return errResult("invalid_input", `key must be one of: ${MODERATION_KEYS.join(", ")}`);
};

/** Is the bot an admin in each group the card watches (and, for hate speech, is AI available). */
export const moderationStatusCard = async (key: string, config: unknown): Promise<ServiceResult<unknown>> => {
    if (key !== "automod" && key !== "hate_speech_prevention") return errResult("invalid_input", `key must be one of: ${MODERATION_KEYS.join(", ")}`);
    const cfg = await configOr(key, config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => (key === "automod" ? automodGroupStatus(readyClient(), cfg.data) : moderationGroupStatus(readyClient(), cfg.data)));
};

// ─── Sends now ────────────────────────────────────────────────────────────────

/** Really sends one scheduled message now. */
export const sendScheduledNow = async (config: unknown, itemId: string): Promise<ServiceResult<unknown>> => {
    if (!itemId) return errResult("invalid_input", "item_id is required");
    const client = readyClient();
    if (!client) return notConnected();
    const cfg = await configOr("scheduled_actions", config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => sendScheduledItemNow(client, cfg.data, itemId), "invalid_input");
};

/** Really posts a quiz, poll or challenge in its groups now. */
export const postEngagementNow = async (config: unknown, id: string, channel?: string): Promise<ServiceResult<unknown>> => {
    if (!id) return errResult("invalid_input", "id is required");
    const ch = isChannel(channel) ? channel : (await loadEngagement()).channel;
    const sender = await senderForChannel(ch);
    if (!sender) return errResult("not_ready", channelUnavailableMessage(ch));
    const cfg = await configOr("quiz_poll_challenge", config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => postActivityNow(sender, cfg.data, id), "invalid_input");
};

/** Draws the winners now and announces them in the groups. */
export const endGiveawayNowCard = async (config: unknown, id: string): Promise<ServiceResult<unknown>> => {
    if (!id) return errResult("invalid_input", "id is required");
    const client = readyClient();
    if (!client) return notConnected();
    const cfg = await configOr("giveaway", config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => endGiveawayNow(client, cfg.data, id), "invalid_input");
};

/** Picks one more winner and announces it. */
export const rerollGiveawayCard = async (config: unknown, id: string): Promise<ServiceResult<unknown>> => {
    if (!id) return errResult("invalid_input", "id is required");
    const client = readyClient();
    if (!client) return notConnected();
    const cfg = await configOr("giveaway", config);
    if (cfg.error !== undefined) return cfg;
    return attempt(() => rerollGiveaway(client, cfg.data, id), "invalid_input");
};

// ─── Invite tracker, commands, AI builder ─────────────────────────────────────

export const getInviteLeaderboard = (): Promise<ServiceResult<{ groups: unknown[] }>> =>
    attempt(async () => ({ groups: (await getLeaderboards(readyClient())) as unknown[] }));

/** Deletes a group's invite counts. Cannot be undone. */
export const resetInviteCounts = async (groupId: string): Promise<ServiceResult<{ success: true; group_id: string }>> => {
    if (typeof groupId !== "string" || !groupId.endsWith("@g.us")) return errResult("invalid_input", "group_id must be a WhatsApp group id (ends with @g.us)");
    return attempt(async () => {
        await resetGroupInvites(groupId);
        return { success: true as const, group_id: groupId };
    });
};

export const getCommandSubmissions = (limit = 200): Promise<ServiceResult<{ submissions: unknown[] }>> => {
    if (!Number.isInteger(limit) || limit < 1 || limit > 1000) return Promise.resolve(errResult("invalid_input", "limit must be a whole number from 1 to 1000"));
    return attempt(async () => ({ submissions: (await listSubmissions(limit)) as unknown[] }));
};

export type FlowDraft = { proposal: unknown; usage: { input_tokens: number; output_tokens: number; cost_usd: number } };

/** AI draft of a conditional flow (or an edit of `current`). Saves nothing. Calls the AI model. */
export const generateFlowDraft = async (prompt: string, current?: unknown): Promise<ServiceResult<FlowDraft> & { usage?: FlowDraft["usage"] }> => {
    const text = typeof prompt === "string" ? prompt.trim() : "";
    if (text.length < 3 || text.length > 2000) return errResult("invalid_input", "Describe the flow in 3–2000 characters");
    let result: Awaited<ReturnType<typeof generateFlow>>;
    try {
        result = await generateFlow(text, current ?? undefined);
    } catch (e) {
        return errResult("internal", message(e));
    }
    const usage = { input_tokens: result.inputTokens, output_tokens: result.outputTokens, cost_usd: result.costUsd };
    if (!result.ok) return { ...errResult("generation_failed", result.error), usage };
    return okResult({ proposal: result.proposal, usage });
};
