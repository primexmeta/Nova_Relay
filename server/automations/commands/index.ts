import { log, safeFetch, db } from "../../config";
import { insertAutoReplyLog } from "../../data";
import type { Channel, ChatSender } from "../../channels/types";
import { getAutomation, getAutomationState, setAutomationState } from "../store";
import { phoneOf } from "../group-event";
import { startFaqMenu } from "../faq";
import { generateReply, loadPromptAutomation } from "../prompt-based";
import { normalizeCommandsConfig, type CommandsConfig } from "./config";
import { handleCommandInput, type CommandContext, type CommandEffect, type CommandOutput, type CommandResult, type CommandSession } from "./engine";

export * from "./config";
export * from "./engine";

export const COMMANDS_KEY = "command_based";

/** sessions are per sender, so several group members can run flows at once */
const sessionKey = (chatId: string, senderId: string) => `session:${chatId}|${senderId}`;

export interface CommandsAutomation { enabled: boolean; channel: Channel; config: CommandsConfig }

export const loadCommands = async (): Promise<CommandsAutomation> => {
    const row = await getAutomation(COMMANDS_KEY);
    return { enabled: !!row?.enabled, channel: row?.channel ?? "web", config: normalizeCommandsConfig(row?.config) };
};

const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export const newRef = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => REF_ALPHABET[b % REF_ALPHABET.length]).join("");

const isAdminNumber = (cfg: CommandsConfig, senderId: string) => {
    const me = phoneOf(senderId).replace(/\D/g, "");
    return cfg.admin_numbers.some((n) => {
        const d = n.replace(/\D/g, "");
        return d.length >= 8 && (me === d || me.endsWith(d));
    });
};

export interface CommandMessage {
    chatId: string;
    senderId: string;
    senderName?: string;
    body: string;
    isGroup: boolean;
}

const sendOutputs = async (sender: ChatSender, chatId: string, outputs: CommandOutput[]) => {
    for (const o of outputs) {
        if (o.type === "text") await sender.sendText(chatId, o.text);
        else await sender.sendMediaUrl(chatId, o.url, o.caption || undefined);
    }
};

const runEffects = async (sender: ChatSender, msg: CommandMessage, effects: CommandEffect[]) => {
    for (const e of effects) {
        try {
            if (e.type === "save") {
                const { error } = await db.from("automation_submissions").insert({
                    automation_key: COMMANDS_KEY, ref: e.ref, source: e.command,
                    chat_id: msg.chatId, contact_id: msg.senderId, contact_name: msg.senderName ?? null, data: e.vars,
                });
                if (error) log.error(`[Commands] save submission: ${error.message}`);
            } else if (e.type === "notify") {
                await sender.sendText(`${e.number}@c.us`, e.text);
            } else {
                // the URL is a customer's: it must not reach this server's own network
                const res = await safeFetch(e.url, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(e.payload),
                    signal: AbortSignal.timeout(10_000),
                });
                if (!res.ok) log.error(`[Commands] webhook ${e.url} → ${res.status}`);
            }
        } catch (err) {
            log.error(`[Commands] ${e.type} failed: ${err instanceof Error ? err.message : err}`);
        }
    }
};

const runDelegate = async (sender: ChatSender, msg: CommandMessage, d: NonNullable<CommandResult["delegate"]>) => {
    if (d.to === "faq") {
        if (!(await startFaqMenu(sender, msg.chatId, msg.senderName))) {
            await sender.sendText(msg.chatId, "The FAQ menu isn't available right now.");
        }
        return;
    }
    const prompt = await loadPromptAutomation();
    if (!prompt.enabled || prompt.channel !== sender.channel || msg.isGroup) {
        await sender.sendText(msg.chatId, "The AI assistant isn't available right now.");
        return;
    }
    const r = await generateReply({ config: prompt.config, history: [], incoming: d.text || "Hi", summary: null, contactIdentifier: msg.chatId });
    if (r.text) {
        await sender.sendText(msg.chatId, r.text);
    } else {
        // no AI model set, or the provider failed: say so instead of leaving the command unanswered
        log.error(`[Commands] AI answer failed for ${msg.chatId}: ${r.error ?? "no reply"}`);
        await sender.sendText(msg.chatId, "The AI assistant isn't available right now.");
    }
};

/**
 * Incoming message (DM or group). "handled" means a command or a running command
 * flow used it — no other automation should reply.
 */
export const handleCommandMessage = async (
    sender: ChatSender,
    msg: CommandMessage,
    preloaded?: CommandsAutomation
): Promise<boolean> => {
    const { enabled, channel, config } = preloaded ?? (await loadCommands());
    if (!enabled || channel !== sender.channel) return false;

    const key = sessionKey(msg.chatId, msg.senderId);
    const prev = await getAutomationState<CommandSession | Record<string, never>>(COMMANDS_KEY, key);
    const session = prev && "command_id" in prev ? (prev as CommandSession) : null;
    const ctx: CommandContext = {
        now: Date.now(),
        name: msg.senderName ?? "",
        phone: phoneOf(msg.senderId).replace(/\D/g, ""),
        isGroup: msg.isGroup,
        isAdmin: isAdminNumber(config, msg.senderId),
        newRef,
    };

    const result = handleCommandInput(config, session, msg.body, ctx);
    if (!result.handled) {
        // drop a timed-out session so it doesn't linger
        const timedOut = !!session && ctx.now - session.updated_at >= config.timeout_minutes * 60_000;
        if (session && (result.session === null || timedOut)) await setAutomationState(COMMANDS_KEY, key, {});
        return false;
    }

    if (result.session !== undefined) await setAutomationState(COMMANDS_KEY, key, result.session ?? {});
    await sendOutputs(sender, msg.chatId, result.outputs);
    await runEffects(sender, msg, result.effects);
    if (result.delegate) await runDelegate(sender, msg, result.delegate);

    await insertAutoReplyLog({
        platform: "whatsapp",
        contact_identifier: msg.chatId,
        reply_type: "command",
        trigger_text: msg.body.slice(0, 200),
        reply_text: `${result.command ? config.prefix + result.command + " · " : ""}${result.event}`,
    });
    log.info(`[Commands] ${msg.chatId}: ${result.command ?? ""} ${result.event}`);
    return true;
};

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

export interface CommandPreviewRequest {
    config: unknown;
    session: CommandSession | null;
    text: string;
    as_admin?: boolean;
    in_group?: boolean;
}

/** One step of the conversation with the unsaved config. Effects are described, not executed. */
export const previewCommand = (req: CommandPreviewRequest) => {
    const cfg = normalizeCommandsConfig(req.config);
    let n = 0;
    const result = handleCommandInput(cfg, req.session ?? null, req.text, {
        now: Date.now(),
        name: "Rahul",
        phone: "919800000001",
        isGroup: !!req.in_group,
        isAdmin: !!req.as_admin,
        newRef: () => `TEST${++n}`,
    });
    const notes = result.effects.map((e) =>
        e.type === "save" ? `Saved to Submissions as #${e.ref}`
            : e.type === "notify" ? `WhatsApp alert to +${e.number}`
                : `Webhook POST to ${e.url}`);
    if (result.delegate) notes.push(result.delegate.to === "faq" ? "Opens the FAQ menu (needs the FAQ card on)" : "Answered by the Prompt based AI (needs it on)");
    if (!result.handled) notes.push("Not a command — other automations (FAQ / AI) would handle this message.");
    return {
        handled: result.handled,
        event: result.event ?? null,
        outputs: result.outputs,
        // undefined (keep) is sent back as the same session
        session: result.session === undefined ? req.session ?? null : result.session,
        notes,
        effects: result.effects,
    };
};

export const listSubmissions = async (limit = 200) => {
    const { data, error } = await db
        .from("automation_submissions")
        .select("id, ref, source, chat_id, contact_id, contact_name, data, created_at")
        .eq("automation_key", COMMANDS_KEY)
        .order("created_at", { ascending: false })
        .limit(Math.min(1000, limit));
    if (error) throw new Error(error.message);
    return data ?? [];
};
