import { log } from "../../config";
import { insertAutoReplyLog } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { isExcludedNumber } from "../prompt-based/decide";
import { normalizeFaqConfig, type FaqConfig } from "./config";
import { renderNumberedMenu, step, type FaqInput, type FaqOutput, type FaqSession, type FaqStepResult } from "./engine";

export * from "./config";
export * from "./engine";

export const FAQ_AUTOMATION_KEY = "faq";

const sessionKey = (chatId: string) => `session:${chatId}`;
const pauseKey = (chatId: string) => `paused:${chatId}`;
/** poll id → chat it was sent to (vote events may carry a different id format, e.g. @lid) */
const pollKey = (pollId: string) => `poll:${pollId}`;

export interface FaqAutomation { enabled: boolean; channel: Channel; config: FaqConfig }

export const loadFaqAutomation = async (): Promise<FaqAutomation> => {
    const row = await getAutomation(FAQ_AUTOMATION_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeFaqConfig(row?.config) };
};

/** True when the card is on for the channel this sender talks through. */
const activeOn = (a: FaqAutomation, sender: ChatSender) => a.enabled && a.channel === sender.channel;

/** Sends the step's outputs; returns the id of the menu (poll / interactive) it sent, if any. */
const sendOutputs = async (sender: ChatSender, chatId: string, outputs: FaqOutput[]): Promise<string | undefined> => {
    let pollId: string | undefined;
    for (const out of outputs) {
        if (out.type === "text") {
            await sender.sendText(chatId, out.text);
        } else if (out.style === "poll") {
            const sent = await sender.sendMenu(chatId, out.title, out.items.map((i) => i.label));
            pollId = sent.id;
        } else {
            await sender.sendText(chatId, renderNumberedMenu(out.title, out.items));
        }
    }
    return pollId;
};

const applyResult = async (sender: ChatSender, chatId: string, input: FaqInput, result: FaqStepResult) => {
    const pollId = await sendOutputs(sender, chatId, result.outputs);
    const session: FaqSession | null = result.session ? { ...result.session, poll_id: pollId ?? result.session.poll_id } : null;
    // keep the row (null data) instead of deleting, so an ended chat restarts cleanly
    await setAutomationState(FAQ_AUTOMATION_KEY, sessionKey(chatId), session ?? {});
    if (pollId) await setAutomationState(FAQ_AUTOMATION_KEY, pollKey(pollId), { chat_id: chatId });
    if (result.pause_hours) {
        await setAutomationState(FAQ_AUTOMATION_KEY, pauseKey(chatId), { until: Date.now() + result.pause_hours * 3_600_000 });
    }
    if (result.outputs.length) {
        await insertAutoReplyLog({
            platform: "whatsapp",
            contact_identifier: chatId,
            reply_type: "faq",
            trigger_text: input.type === "text" ? input.text : `[poll] ${input.label}`,
            reply_text: `${result.event}${result.question ? `: ${result.question}` : ""}`,
        });
    }
};

const readSession = async (chatId: string): Promise<FaqSession | null> => {
    const s = await getAutomationState<Partial<FaqSession>>(FAQ_AUTOMATION_KEY, sessionKey(chatId));
    return s && Array.isArray(s.menu) && typeof s.updated_at === "number" ? (s as FaqSession) : null;
};

export type FaqOutcome = "handled" | "paused" | "not_handled";

/**
 * Incoming DM text. "handled"/"paused" mean the FAQ owns this chat right now, so
 * flows and the AI must not reply as well.
 */
export const handleFaqMessage = async (
    sender: ChatSender,
    chatId: string,
    body: string,
    name?: string,
    preloaded?: FaqAutomation
): Promise<FaqOutcome> => {
    const automation = preloaded ?? (await loadFaqAutomation());
    const { config } = automation;
    if (!activeOn(automation, sender) || isExcludedNumber(chatId, config.excluded_numbers)) return "not_handled";

    const paused = await getAutomationState<{ until: number }>(FAQ_AUTOMATION_KEY, pauseKey(chatId));
    if (paused && paused.until > Date.now()) return "paused";

    const input: FaqInput = { type: "text", text: body };
    const result = step(config, await readSession(chatId), input, { now: Date.now(), name });
    if (!result.handled) return "not_handled";
    await applyResult(sender, chatId, input, result);
    log.info(`[FAQ] ${chatId}: ${result.event}${result.question ? ` — ${result.question}` : ""}`);
    return "handled";
};

/** A tap on one of our FAQ menus (poll / interactive). Only the menu currently open for that chat counts. */
export const handleFaqVote = async (sender: ChatSender, pollMessageId: string, label: string): Promise<void> => {
    const automation = await loadFaqAutomation();
    if (!activeOn(automation, sender)) return;
    const mapped = await getAutomationState<{ chat_id?: string }>(FAQ_AUTOMATION_KEY, pollKey(pollMessageId));
    if (!mapped?.chat_id) return; // not one of our FAQ polls
    const chatId = mapped.chat_id;
    const session = await readSession(chatId);
    if (!session || session.poll_id !== pollMessageId) return;

    const input: FaqInput = { type: "vote", label };
    const result = step(automation.config, session, input, { now: Date.now() });
    if (!result.handled || result.event === "ignored") return;
    await applyResult(sender, chatId, input, result);
    log.info(`[FAQ] ${chatId}: poll → ${result.event}${result.question ? ` — ${result.question}` : ""}`);
};

// ---------------------------------------------------------------------------
// Dashboard preview — stateless: the dashboard holds the session between calls.
// ---------------------------------------------------------------------------

export interface FaqPreviewRequest {
    config: unknown;
    session: FaqSession | null;
    input: FaqInput;
    test_number?: string;
}

export const previewFaq = (req: FaqPreviewRequest): FaqStepResult & { note?: string } => {
    const config = normalizeFaqConfig(req.config);
    if (req.test_number && isExcludedNumber(req.test_number, config.excluded_numbers)) {
        return { handled: false, event: "ignored", outputs: [], session: null, note: "This number is excluded — FAQ stays silent." };
    }
    const result = step(config, req.session ?? null, req.input, { now: Date.now(), name: "Rahul" });
    if (!result.handled) {
        return { ...result, note: "No trigger keyword matched — the message goes to Conditions/AI automations instead." };
    }
    return result;
};

/**
 * Opens the FAQ main menu right away (e.g. from a "/start" command), whatever the
 * FAQ trigger setting. Returns false when the FAQ card is off (or on another channel) or has no questions.
 */
export const startFaqMenu = async (sender: ChatSender, chatId: string, name?: string): Promise<boolean> => {
    const automation = await loadFaqAutomation();
    if (!activeOn(automation, sender)) return false;
    const input: FaqInput = { type: "text", text: "" };
    const result = step({ ...automation.config, trigger: "any" }, null, input, { now: Date.now(), name });
    if (!result.handled) return false;
    await applyResult(sender, chatId, input, result);
    return true;
};
