import { getAutomation, getAutomationState, setAutomationState } from "../store";
import type { Channel } from "../../channels/types";
import { normalizePromptConfig, type PromptAutomationConfig } from "./config";
import { decide, isExcludedNumber, isWithinActiveHours, type Decision } from "./decide";
import { generateReply, type ChatTurn } from "./reply";

export * from "./config";
export * from "./decide";
export { generateReply } from "./reply";
export type { ChatTurn } from "./reply";

export const PROMPT_AUTOMATION_KEY = "prompt_based";

export const loadPromptAutomation = async (): Promise<{ enabled: boolean; channel: Channel; config: PromptAutomationConfig }> => {
    const row = await getAutomation(PROMPT_AUTOMATION_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizePromptConfig(row?.config) };
};

const pauseKey = (contactId: string) => `paused:${contactId}`;

export const isAiPaused = async (contactId: string): Promise<boolean> => {
    const s = await getAutomationState<{ until: number }>(PROMPT_AUTOMATION_KEY, pauseKey(contactId));
    return !!s && s.until > Date.now();
};

/** After a handover the AI stays quiet for this contact so a human can reply. */
export const pauseAi = (contactId: string, hours: number) =>
    setAutomationState(PROMPT_AUTOMATION_KEY, pauseKey(contactId), { until: Date.now() + hours * 3_600_000 });

/** Gate checks that depend on who is writing and when (not on the message text). */
export const gateFor = (cfg: PromptAutomationConfig, contactId: string, now = new Date()): "ok" | "excluded" | "outside_hours" => {
    if (isExcludedNumber(contactId, cfg.excluded_numbers)) return "excluded";
    if (!isWithinActiveHours(cfg.active_hours, now)) return "outside_hours";
    return "ok";
};

// ---------------------------------------------------------------------------
// Dashboard preview — same decision + prompt as live, but nothing is sent or stored.
// ---------------------------------------------------------------------------

export interface PreviewRequest {
    config: unknown;
    /** the conversation so far; the last item must be the customer's new message */
    conversation: Array<{ from: "customer" | "business"; text: string }>;
    test_number?: string;
}

export interface PreviewResponse {
    action: Decision["action"] | "excluded" | "outside_hours";
    reply: string | null;
    note: string;
    system_prompt?: string;
    error?: string;
}

export const previewPromptAutomation = async (req: PreviewRequest): Promise<PreviewResponse> => {
    const cfg = normalizePromptConfig(req.config);
    const turns: ChatTurn[] = (req.conversation ?? [])
        .filter((t) => typeof t?.text === "string" && t.text.trim())
        .slice(-20)
        .map((t) => ({ fromMe: t.from === "business", body: t.text }));
    const last = turns[turns.length - 1];
    if (!last || last.fromMe) return { action: "silent", reply: null, note: "Send a customer message to preview a reply." };

    if (req.test_number) {
        const gate = gateFor(cfg, req.test_number);
        if (gate === "excluded") return { action: "excluded", reply: null, note: "This number is in the excluded list — no reply." };
        if (gate === "outside_hours") return { action: "outside_hours", reply: null, note: "Outside active hours — the AI would stay silent right now." };
    }

    const d = decide(cfg, last.body, false);
    switch (d.action) {
        case "handover":
            return { action: d.action, reply: d.text, note: `Handover keyword "${d.keyword}" — AI pauses for ${cfg.handover.pause_hours}h for this contact.` };
        case "fallback":
            return { action: d.action, reply: d.text, note: `Restricted topic "${d.topic}" — fallback message sent.` };
        case "silent":
            return { action: d.action, reply: null, note: `Restricted topic "${d.topic}" — fallback mode is silent, no reply.` };
        default: {
            const result = await generateReply({ config: cfg, history: turns.slice(0, -1), incoming: last.body, summary: null });
            if (!result.text) {
                const fallback = cfg.fallback_mode === "reply" && cfg.fallback_message.trim() ? cfg.fallback_message : null;
                return { action: "ai", reply: fallback, note: fallback ? "AI failed — fallback message sent." : "AI failed — no reply.", system_prompt: result.systemPrompt, error: result.error };
            }
            const delay = cfg.reply_delay_seconds ? ` Live replies wait ${cfg.reply_delay_seconds}s first.` : "";
            return { action: "ai", reply: result.text, note: `AI reply.${delay}`, system_prompt: result.systemPrompt };
        }
    }
};
