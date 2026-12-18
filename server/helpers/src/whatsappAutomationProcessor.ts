import { env, log, getWhatsAppClient, addDebugStep, writeDebugReport } from "../../config";
import type { DebugTrace } from "../../config";
import {
    getAutomationSettings,
    getConditionalFlows,
    getActiveFlowSession,
    upsertFlowSession,
    endFlowSession,
    isContactOptedOut,
    markContactOptedOut,
    insertAutoReplyLog,
    markWAMessageAutoReplied,
    type ConditionalFlow,
    type ConditionalFlowStep,
} from "../../data";
import { db } from "../../config";
import { syncAndGetChatHistory } from "./chatHistory";
import { fetchConversationSummary, refreshConversationSummary } from "./conversationSummary";
import { webSender, type ChatSender } from "../../channels";
import { getAutomation } from "../../automations/store";
import { loadFaqAutomation, handleFaqMessage, handleFaqVote } from "../../automations/faq";
import { handleInviteCommand, handleInviteJoin, handleInviteLeave } from "../../automations/invite-tracker";
import { handleGroupWelcome } from "../../automations/group-welcome";
import { handleGiveawayMessage, handleGiveawayReaction, type ReactionEvent } from "../../automations/giveaway";
import { handleEngagementMessage, handleEngagementVote } from "../../automations/engagement";
import { handleModerationMessage } from "../../automations/moderation";
import { handleAutomodMessage } from "../../automations/automod";
import { handleCommandMessage, loadCommands } from "../../automations/commands";
import { loadLeadCaptureAutomation, captureLead } from "../../automations/lead-capture";
import { loadBookingRequestsAutomation, handleBookingRequest } from "../../automations/booking-requests";
import { loadSupportTicketsAutomation, handleSupportTicket } from "../../automations/support-tickets";
import { handleFeedbackResponse, loadFeedbackRequestsAutomation } from "../../automations/feedback-requests";
import { enrollInDripCampaign, loadDripCampaignsAutomation } from "../../automations/drip-campaigns";
import { loadConversationTagsAutomation, tagConversation } from "../../automations/conversation-tags";
import { loadBusinessHoursAutomation, handleBusinessHours } from "../../automations/business-hours";
import { loadAutoTranslationAutomation, translateIncoming } from "../../automations/auto-translation";
import type { GroupMessageEvent } from "../../automations/group-event";
import { loadPromptAutomation, gateFor, decide, isAiPaused, pauseAi, generateReply, containsKeyword } from "../../automations/prompt-based";
import { chatAiBlock, phoneForChatId } from "../../data/src/chatAi/chatAi";

// ---------------------------------------------------------------------------
// Opt-out keywords
// ---------------------------------------------------------------------------

// Only the whole message: "cancel my order" or "end of season sale?" must not opt anyone out of everything.
const OPT_OUT_KEYWORDS = ["stop", "unsubscribe", "opt out", "optout"];
const OPT_OUT_ACK = "You have been unsubscribed. You will no longer receive automated messages from us.";

const isOptOutRequest = (text: string): boolean => {
    const norm = text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();
    return OPT_OUT_KEYWORDS.includes(norm);
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

// whole words: a trigger "hi" must not fire on "this", an option "1" must not match "10"
const matchesKeywords = (body: string, keywords: string[]): boolean => containsKeyword(body, keywords) !== null;

/** A flow conversation left alone this long is over: the next message starts fresh. */
const FLOW_SESSION_TTL_MS = 24 * 3_600_000;

const findStep = (flow: ConditionalFlow, stepId: string): ConditionalFlowStep | undefined =>
    flow.steps.find((s) => s.id === stepId);

const resolveNextStep = (step: ConditionalFlowStep, reply: string): string | null => {
    for (const option of step.options) {
        if (containsKeyword(reply, option.match)) return option.next_step;
    }
    return step.fallback_step;
};

/** The QR-linked number as a sender, when it is up. */
const defaultWebSender = (): ChatSender | null => {
    const client = getWhatsAppClient();
    return client ? webSender(client) : null;
};

// ---------------------------------------------------------------------------
// Send helper
// ---------------------------------------------------------------------------

const sendAutoReply = async (
    sender: ChatSender,
    from: string,
    body: string,
    inboxMessageId: string | undefined,
    text: string,
    replyType: "ai" | "conditional_flow" | "fallback" | "opt_out_ack" | "handover",
    flowId?: string,
    stepId?: string
): Promise<void> => {
    await sender.sendText(from, text);
    if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
    await insertAutoReplyLog({
        platform: "whatsapp",
        contact_identifier: from,
        reply_type: replyType,
        trigger_text: body,
        reply_text: text,
        flow_id: flowId,
        flow_step_id: stepId,
    });
};

// ---------------------------------------------------------------------------
// Main processor
// ---------------------------------------------------------------------------

export interface DmOptions {
    /** sender to reply through; defaults to the QR-linked number */
    sender?: ChatSender;
    /** the incoming message id (for quoting / reacting) */
    messageId?: string;
}

/**
 * Processes an incoming WhatsApp DM through the automation engine.
 *
 * Production guards:
 *  - Opt-out:  STOP/unsubscribe → ACK + mark opted-out permanently
 *  - Dedup:    inbox row already has auto_replied_at → skip
 *  - Logging:  every reply written to auto_reply_log
 *
 * Priority: commands → FAQ → conditional flows → AI reply
 */
export const processWhatsAppAutomation = async (
    from: string,
    messageBody: string,
    inboxMessageId?: string,
    senderName?: string,
    options: DmOptions = {}
): Promise<void> => {
    const trace: DebugTrace = {
        from,
        messageBody,
        inboxMessageId,
        startedAt: new Date().toISOString(),
        steps: [],
        outcome: "pending",
    };

    try {
        const sender = options.sender ?? defaultWebSender();
        if (!sender) {
            addDebugStep(env.debugModeOn, trace, "WhatsApp Client", "SKIP — client not initialized");
            trace.outcome = "skipped";
            writeDebugReport(env.debugModeOn, trace);
            return;
        }
        addDebugStep(env.debugModeOn, trace, "Channel", `OK — ${sender.channel}`);
        const on = (a: { enabled: boolean; channel: string }) => a.enabled && a.channel === sender.channel;

        // Conditional flows still use automation_settings for on/off; their channel
        // lives on the 'conditions_based' card row like every other card.
        const [settings, conditionsRow, promptAutomation, faqAutomation, commandAutomation, leadCaptureAutomation, conversationTagsAutomation, businessHoursAutomation, bookingRequestsAutomation, supportTicketsAutomation, feedbackRequestsAutomation, dripCampaignsAutomation, autoTranslationAutomation] = await Promise.all([
            getAutomationSettings("whatsapp"),
            getAutomation("conditions_based"),
            loadPromptAutomation(),
            loadFaqAutomation(),
            loadCommands(),
            loadLeadCaptureAutomation(),
            loadConversationTagsAutomation(),
            loadBusinessHoursAutomation(),
            loadBookingRequestsAutomation(),
            loadSupportTicketsAutomation(),
            loadFeedbackRequestsAutomation(),
            loadDripCampaignsAutomation(),
            loadAutoTranslationAutomation(),
        ]);
        const conditionalEnabled = !!settings?.conditional_enabled && (conditionsRow?.channel ?? "web") === sender.channel;
        const aiEnabled = on(promptAutomation);
        const faqEnabled = on(faqAutomation);
        const commandsEnabled = on(commandAutomation);
        const leadCaptureEnabled = on(leadCaptureAutomation);
        const conversationTagsEnabled = on(conversationTagsAutomation);
        const businessHoursEnabled = on(businessHoursAutomation);
        const bookingRequestsEnabled = on(bookingRequestsAutomation);
        const supportTicketsEnabled = on(supportTicketsAutomation);
        const feedbackRequestsEnabled = on(feedbackRequestsAutomation);
        const dripCampaignsEnabled = on(dripCampaignsAutomation);
        const autoTranslationEnabled = on(autoTranslationAutomation);
        addDebugStep(env.debugModeOn, trace, "Automation Settings", "OK", {
            channel: sender.channel,
            prompt_based_enabled: aiEnabled,
            conditional_enabled: conditionalEnabled,
            faq_enabled: faqEnabled,
            commands_enabled: commandsEnabled,
            lead_capture_enabled: leadCaptureEnabled,
            conversation_tags_enabled: conversationTagsEnabled,
            business_hours_enabled: businessHoursEnabled,
            booking_requests_enabled: bookingRequestsEnabled,
            support_tickets_enabled: supportTicketsEnabled,
            feedback_requests_enabled: feedbackRequestsEnabled,
            drip_campaigns_enabled: dripCampaignsEnabled,
            auto_translation_enabled: autoTranslationEnabled,
        });

        if (!aiEnabled && !conditionalEnabled && !faqEnabled && !commandsEnabled && !leadCaptureEnabled && !conversationTagsEnabled && !businessHoursEnabled && !bookingRequestsEnabled && !supportTicketsEnabled && !feedbackRequestsEnabled && !dripCampaignsEnabled && !autoTranslationEnabled) {
            addDebugStep(env.debugModeOn, trace, "Feature Flags", "SKIP — no automation is on");
            trace.outcome = "skipped";
            writeDebugReport(env.debugModeOn, trace);
            return;
        }

        const body = messageBody.trim();

        // ── Opt-out check ─────────────────────────────────────────────────────
        if (isOptOutRequest(body)) {
            addDebugStep(env.debugModeOn, trace, "Opt-out Check", "MATCH — opt-out keyword detected", { body });
            await markContactOptedOut("whatsapp", from);
            await endFlowSession("whatsapp", from);
            await sendAutoReply(sender, from, body, inboxMessageId, OPT_OUT_ACK, "opt_out_ack");
            addDebugStep(env.debugModeOn, trace, "Opt-out ACK", "SENT — contact marked opted out and ack sent");
            log.info(`[AutoWA] ${from} opted out`);
            trace.outcome = "sent";
            writeDebugReport(env.debugModeOn, trace);
            return;
        }
        addDebugStep(env.debugModeOn, trace, "Opt-out Check", "PASS — no opt-out keyword");

        // ── Already opted out ─────────────────────────────────────────────────
        const optedOut = await isContactOptedOut("whatsapp", from);
        if (optedOut) {
            addDebugStep(env.debugModeOn, trace, "Opted Out Guard", "SKIP — contact is opted out");
            log.info(`[AutoWA] ${from} is opted out — skipping`);
            trace.outcome = "skipped";
            writeDebugReport(env.debugModeOn, trace);
            return;
        }
        addDebugStep(env.debugModeOn, trace, "Opted Out Guard", "PASS — contact is not opted out");

        // ── Bot replies off or paused for this chat ───────────────────────────
        // The owner turned them off for this person, or a person replied here recently (dashboard, phone, API, MCP):
        // no bot answers. The passive taps below (lead capture, tags, drip enrolment, translation) still run.
        const chatPhone = await phoneForChatId(from);
        const quiet = chatPhone ? await chatAiBlock(chatPhone) : null;
        const quietNow = async () => (chatPhone ? (await chatAiBlock(chatPhone)) !== null : false);
        addDebugStep(env.debugModeOn, trace, "Chat AI", quiet ? `QUIET — bot replies are ${quiet} for this chat` : "PASS — bot replies are on");

        // ── Business hours ────────────────────────────────────────────────────
        // Outside hours this sends the away message and owns the chat -- no AI/FAQ/commands
        // reply on top of it. Checked before the passive taps below so a closed business
        // doesn't also burn an extraction call on messages it's about to short-circuit.
        if (businessHoursEnabled && !quiet) {
            const hoursOutcome = await handleBusinessHours(sender, from, senderName, businessHoursAutomation);
            addDebugStep(env.debugModeOn, trace, "Business Hours", hoursOutcome);
            if (hoursOutcome === "blocked") {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── Feedback response ─────────────────────────────────────────────────
        // A pending rating question (sent by the ticker after a ticket resolves) owns the
        // chat for its one reply -- checked before the passive taps so a "4, thanks!" never
        // gets mis-read as a lead or a new support issue.
        if (feedbackRequestsEnabled && !quiet) {
            const feedbackOutcome = await handleFeedbackResponse(sender, from, body);
            addDebugStep(env.debugModeOn, trace, "Feedback Response", feedbackOutcome);
            if (feedbackOutcome === "handled") {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── Lead capture + conversation tagging (passive) ─────────────────────
        // Neither sends anything nor gates the reply below -- fire-and-forget so a slow
        // extraction call can't add latency to the actual automated reply.
        if (leadCaptureEnabled) {
            void captureLead(sender, from, body, senderName, leadCaptureAutomation);
            addDebugStep(env.debugModeOn, trace, "Lead Capture", "dispatched (async, non-blocking)");
        }
        if (conversationTagsEnabled) {
            void tagConversation(sender, from, body, senderName, conversationTagsAutomation);
            addDebugStep(env.debugModeOn, trace, "Conversation Tags", "dispatched (async, non-blocking)");
        }
        if (dripCampaignsEnabled) {
            void enrollInDripCampaign(sender, from, body, senderName, dripCampaignsAutomation);
            addDebugStep(env.debugModeOn, trace, "Drip Campaigns", "dispatched (async, non-blocking)");
        }
        if (autoTranslationEnabled) {
            void translateIncoming(sender, from, body, false, autoTranslationAutomation);
            addDebugStep(env.debugModeOn, trace, "Auto Translation", "dispatched (async, non-blocking)");
        }

        if (quiet) {
            log.info(`[AutoWA] Bot replies are ${quiet} for ${from}: not replying`);
            trace.outcome = "skipped";
            writeDebugReport(env.debugModeOn, trace);
            return;
        }

        // ── Dedup guard ───────────────────────────────────────────────────────
        if (inboxMessageId) {
            try {
                const { data } = await db
                    .from("whatsapp_inbox_messages")
                    .select("auto_replied_at")
                    .eq("id", inboxMessageId)
                    .single();
                if (data?.auto_replied_at) {
                    addDebugStep(env.debugModeOn, trace, "Dedup Guard", "SKIP — message already auto-replied", { auto_replied_at: data.auto_replied_at });
                    log.info(`[AutoWA] Message ${inboxMessageId} already auto-replied — skipping`);
                    trace.outcome = "skipped";
                    writeDebugReport(env.debugModeOn, trace);
                    return;
                }
                addDebugStep(env.debugModeOn, trace, "Dedup Guard", "PASS — not yet replied", { auto_replied_at: null });
            } catch (err) {
                addDebugStep(env.debugModeOn, trace, "Dedup Guard", `WARN — check failed (proceeding): ${err instanceof Error ? err.message : String(err)}`);
            }
        } else {
            addDebugStep(env.debugModeOn, trace, "Dedup Guard", "SKIP check — no inboxMessageId provided");
        }

        // ── 0a. Commands (/order, /info …) and running command flows ──────────
        // Highest priority: a command always wins over FAQ, flows and AI.
        if (commandsEnabled) {
            const used = await handleCommandMessage(sender, { chatId: from, senderId: from, senderName, body, isGroup: false }, commandAutomation);
            addDebugStep(env.debugModeOn, trace, "Commands", used ? "handled" : "not a command");
            if (used) {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── 0b. FAQ menu ────────────────────────────────────────────────────────
        // While a customer is inside the FAQ (or handed over to a human from it),
        // the FAQ owns the chat: flows and AI stay quiet.
        if (faqEnabled) {
            const faqOutcome = await handleFaqMessage(sender, from, body, senderName, faqAutomation);
            addDebugStep(env.debugModeOn, trace, "FAQ", faqOutcome);
            if (faqOutcome !== "not_handled") {
                if (faqOutcome === "handled" && inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = faqOutcome === "handled" ? "sent" : "skipped";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── 0c. Booking requests ────────────────────────────────────────────────
        // A pending "what date/time?" question owns the chat the same way FAQ does, but
        // only for the one or two messages it takes to fill in -- then it's handled: false
        // and everything below behaves as if this card didn't exist.
        if (bookingRequestsEnabled) {
            const bookingOutcome = await handleBookingRequest(sender, from, body, senderName, bookingRequestsAutomation);
            addDebugStep(env.debugModeOn, trace, "Booking Requests", bookingOutcome);
            if (bookingOutcome === "handled") {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── 0d. Support tickets ─────────────────────────────────────────────────
        // Same shape as Booking requests: a pending "tell me more" question owns the chat
        // for one message, then gets out of the way.
        if (supportTicketsEnabled) {
            const ticketOutcome = await handleSupportTicket(sender, from, body, senderName, supportTicketsAutomation);
            addDebugStep(env.debugModeOn, trace, "Support Tickets", ticketOutcome);
            if (ticketOutcome === "handled") {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
        }

        // ── 1. Conditional flows ───────────────────────────────────────────────
        if (conditionalEnabled) {
            addDebugStep(env.debugModeOn, trace, "Conditional Flows", "ENABLED — checking active session");
            let activeSession = await getActiveFlowSession("whatsapp", from);
            const lastActivity = activeSession ? Date.parse(activeSession.last_activity) : NaN;
            if (activeSession && Number.isFinite(lastActivity) && Date.now() - lastActivity > FLOW_SESSION_TTL_MS) {
                addDebugStep(env.debugModeOn, trace, "Flow Session", "EXPIRED — older than 24 hours, ending it");
                await endFlowSession("whatsapp", from);
                activeSession = null;
            }

            if (activeSession) {
                addDebugStep(env.debugModeOn, trace, "Flow Session", "FOUND active session", { flow_id: activeSession.flow_id, current_step_id: activeSession.current_step_id });
                const flows = await getConditionalFlows("whatsapp");
                // a flow switched off stops its open conversations too
                const flow = flows.find((f) => f.id === activeSession!.flow_id && f.is_active);

                if (!flow) {
                    addDebugStep(env.debugModeOn, trace, "Flow Lookup", "WARN — active session references unknown flow, ending session", { flow_id: activeSession.flow_id });
                    await endFlowSession("whatsapp", from);
                } else {
                    addDebugStep(env.debugModeOn, trace, "Flow Lookup", "OK", { flow_name: flow.name, total_steps: flow.steps.length });
                    const currentStep = findStep(flow, activeSession.current_step_id);
                    if (!currentStep) {
                        addDebugStep(env.debugModeOn, trace, "Step Lookup", "WARN — current step not found in flow, ending session", { step_id: activeSession.current_step_id });
                        await endFlowSession("whatsapp", from);
                    } else {
                        addDebugStep(env.debugModeOn, trace, "Step Lookup", "OK", { step_id: currentStep.id, options_count: currentStep.options?.length ?? 0 });
                        const nextStepId = resolveNextStep(currentStep, body);
                        addDebugStep(env.debugModeOn, trace, "Resolve Next Step", nextStepId ? `→ ${nextStepId}` : "null — no match (fallback_step also null)", { nextStepId });

                        const nextStep = nextStepId === null ? undefined : findStep(flow, nextStepId);
                        if (nextStepId === null) {
                            // the reply matched no branch: end the flow and let the trigger check and the AI answer it
                            addDebugStep(env.debugModeOn, trace, "Flow End", "No next step — ending session, continuing");
                            log.info(`[AutoFlow] No next step for ${from}, ending session`);
                            await endFlowSession("whatsapp", from);
                        } else if (!nextStep) {
                            addDebugStep(env.debugModeOn, trace, "Next Step Lookup", "WARN — next step ID not found in flow, ending session", { nextStepId });
                            await endFlowSession("whatsapp", from);
                            trace.outcome = "skipped";
                            writeDebugReport(env.debugModeOn, trace);
                            return;
                        } else {
                            addDebugStep(env.debugModeOn, trace, "Send Conditional Reply", "SENDING", { message: nextStep.message.slice(0, 100) });
                            await sendAutoReply(sender, from, body, inboxMessageId, nextStep.message, "conditional_flow", flow.id, nextStepId);
                            addDebugStep(env.debugModeOn, trace, "Send Conditional Reply", "SENT ✅");

                            // a step waits for the next message when it has branches or an "if nothing matches" step
                            if ((!nextStep.options || nextStep.options.length === 0) && !nextStep.fallback_step) {
                                addDebugStep(env.debugModeOn, trace, "Flow Session Update", "No more options — ending session");
                                await endFlowSession("whatsapp", from);
                            } else {
                                addDebugStep(env.debugModeOn, trace, "Flow Session Update", `Advancing to step ${nextStepId}`);
                                await upsertFlowSession("whatsapp", from, flow.id, nextStepId);
                            }
                            trace.outcome = "sent";
                            writeDebugReport(env.debugModeOn, trace);
                            return;
                        }
                    }
                }
            } else {
                addDebugStep(env.debugModeOn, trace, "Flow Session", "No active session — checking trigger keywords");
            }

            const activeFlows = (await getConditionalFlows("whatsapp")).filter((f) => f.is_active);
            addDebugStep(env.debugModeOn, trace, "Active Flows", `Found ${activeFlows.length} active flow(s)`, activeFlows.map(f => ({ id: f.id, name: f.name, trigger_keywords: f.trigger_keywords })));

            for (const flow of activeFlows) {
                if (matchesKeywords(body, flow.trigger_keywords)) {
                    const firstStep = flow.steps[0];
                    if (!firstStep) {
                        addDebugStep(env.debugModeOn, trace, `Flow "${flow.name}" Trigger`, "WARN — flow has no steps, skipping");
                        continue;
                    }
                    addDebugStep(env.debugModeOn, trace, `Flow "${flow.name}" Trigger`, "MATCH — triggering flow", { keyword_match: flow.trigger_keywords, first_step: firstStep.id });
                    log.info(`[AutoFlow] Triggered flow "${flow.name}" for ${from}`);
                    await sendAutoReply(sender, from, body, inboxMessageId, firstStep.message, "conditional_flow", flow.id, firstStep.id);
                    addDebugStep(env.debugModeOn, trace, "Send Flow First Step", "SENT ✅", { message: firstStep.message.slice(0, 100) });
                    if ((firstStep.options && firstStep.options.length > 0) || firstStep.fallback_step) {
                        await upsertFlowSession("whatsapp", from, flow.id, firstStep.id);
                        addDebugStep(env.debugModeOn, trace, "Flow Session", "Created session for step", { step_id: firstStep.id });
                    }
                    trace.outcome = "sent";
                    writeDebugReport(env.debugModeOn, trace);
                    return;
                }
            }
            addDebugStep(env.debugModeOn, trace, "Conditional Flows", "No flow triggered — falling through to AI");
        } else {
            addDebugStep(env.debugModeOn, trace, "Conditional Flows", "DISABLED");
        }

        // ── 2. Prompt-based AI reply ───────────────────────────────────────────
        if (aiEnabled) {
            const cfg = promptAutomation.config;

            const gate = gateFor(cfg, from);
            if (gate !== "ok") {
                addDebugStep(env.debugModeOn, trace, "Prompt Automation", `SKIP — ${gate}`);
                trace.outcome = "skipped";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }

            const decision = decide(cfg, body, await isAiPaused(from));
            addDebugStep(env.debugModeOn, trace, "Prompt Automation", `Decision: ${decision.action}`, decision);

            if (decision.action === "handover") {
                await sendAutoReply(sender, from, body, inboxMessageId, decision.text, "handover");
                await pauseAi(from, cfg.handover.pause_hours);
                log.info(`[AutoAI] Handover requested by ${from} — AI paused ${cfg.handover.pause_hours}h`);
                trace.outcome = "sent";
            } else if (decision.action === "fallback") {
                log.info(`[AutoAI] Restricted topic from ${from} — sending fallback`);
                await sendAutoReply(sender, from, body, inboxMessageId, decision.text, "fallback");
                trace.outcome = "sent";
            } else if (decision.action === "ai") {
                if (cfg.reply_delay_seconds > 0) {
                    addDebugStep(env.debugModeOn, trace, "AI Delay", `Waiting ${cfg.reply_delay_seconds}s before replying`);
                    await new Promise((r) => setTimeout(r, cfg.reply_delay_seconds * 1000));
                    // a person may have answered (or turned the bot off) while it waited
                    if (await quietNow()) {
                        addDebugStep(env.debugModeOn, trace, "Chat AI", "QUIET — a person replied or turned bot replies off during the delay");
                        trace.outcome = "skipped";
                        writeDebugReport(env.debugModeOn, trace);
                        return;
                    }
                }
                // read the live chat (includes replies typed on the phone)
                const [history, conversationSummary] = await Promise.all([
                    syncAndGetChatHistory(from, 20),
                    fetchConversationSummary(from),
                ]);
                addDebugStep(env.debugModeOn, trace, "Chat History", `Fetched ${history.length} message(s)`, {
                    summary: conversationSummary ? `${conversationSummary.length} chars` : null,
                });

                const result = await generateReply({
                    config: cfg,
                    history: history.map((m) => ({ fromMe: m.fromMe, body: m.body ?? "" })),
                    incoming: body,
                    summary: conversationSummary,
                    contactIdentifier: from,
                });

                if (result.text && (await quietNow())) {
                    addDebugStep(env.debugModeOn, trace, "Chat AI", "QUIET — a person replied while the AI was writing");
                    trace.outcome = "skipped";
                } else if (result.text) {
                    await sendAutoReply(sender, from, body, inboxMessageId, result.text, "ai");
                    log.success(`[AutoAI] Reply sent to ${from} (${sender.channel})`);
                    refreshConversationSummary(from, history).catch(() => {});
                    trace.outcome = "sent";
                } else if (!result.notConfigured && cfg.fallback_mode === "reply" && cfg.fallback_message.trim()) {
                    addDebugStep(env.debugModeOn, trace, "Fallback", `AI returned nothing (${result.error ?? "unknown"}) — sending fallback`);
                    await sendAutoReply(sender, from, body, inboxMessageId, cfg.fallback_message, "fallback");
                    trace.outcome = "sent";
                } else {
                    trace.outcome = "skipped";
                }
            } else {
                // "silent" (restricted topic, silent fallback) or "paused" (human handover active)
                trace.outcome = "skipped";
            }
        } else {
            addDebugStep(env.debugModeOn, trace, "AI Reply", "DISABLED");
            trace.outcome = "skipped";
        }
    } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        addDebugStep(env.debugModeOn, trace, "UNHANDLED ERROR", msg);
        trace.error = msg;
        trace.outcome = "error";
        log.error(`[AutoWA] Unhandled error for ${from}: ${msg}`);
    }

    writeDebugReport(env.debugModeOn, trace);
};


/**
 * Someone tapped an option on a menu we sent: FAQ menus (personal chats) or
 * quiz / poll activities. `chatId` is the chat the menu was sent to.
 */
export const processWhatsAppPollVote = async (
    chatId: string,
    pollMessageId: string,
    voterId: string,
    options: string[],
    senderOverride?: ChatSender,
    voterName?: string
): Promise<void> => {
    const sender = senderOverride ?? defaultWebSender();
    if (!sender) return;
    try {
        if (chatId.endsWith("@g.us")) {
            // quiz / poll menus are ours when a link exists
            await handleEngagementVote(pollMessageId, voterId, options, voterName);
            return;
        }
        if (!options[0] || (await isContactOptedOut("whatsapp", chatId))) return;
        const phone = await phoneForChatId(chatId);
        if (phone && (await chatAiBlock(phone))) return;
        await handleFaqVote(sender, pollMessageId, options[0]);
    } catch (error) {
        log.error(`[Polls] Vote error for ${chatId}: ${error instanceof Error ? error.message : String(error)}`);
    }
};

/**
 * New message in a group — moderation and automod first, then commands, giveaway entries,
 * quiz/challenge replies, invite commands. Media without a caption (empty body) only goes to automod.
 */
export const processWhatsAppGroupMessage = async (ev: GroupMessageEvent): Promise<void> => {
    const client = getWhatsAppClient();
    if (!client) return;
    const sender = webSender(client);
    try {
        if (!ev.body.trim()) {
            await handleAutomodMessage(client, ev);
            return;
        }
        // moderation first: a removed message goes nowhere else, not even to translation
        if ((await handleModerationMessage(client, ev)) || (await handleAutomodMessage(client, ev))) return;
        // passive, never consumes the message: runs alongside whichever automation below handles it
        void translateIncoming(sender, ev.chatId, ev.body, true, undefined, ev.senderId);
        // first automation that uses the message wins
        void ((await handleCommandMessage(sender, { chatId: ev.chatId, senderId: ev.senderId, senderName: ev.senderName, body: ev.body, isGroup: true })) ||
            (await handleGiveawayMessage(client, ev)) ||
            (await handleEngagementMessage(sender, { chatId: ev.chatId, senderId: ev.senderId, senderName: ev.senderName, body: ev.body, messageId: ev.msg.id._serialized })) ||
            (await handleInviteCommand(client, ev.chatId, ev.senderId, ev.body)));
    } catch (error) {
        log.error(`[Groups] Automation error in ${ev.chatId}: ${error instanceof Error ? error.message : String(error)}`);
    }
};

/** Someone reacted to a message (or removed a reaction) — Giveaway "react to enter". */
export const processWhatsAppReaction = async (ev: ReactionEvent): Promise<void> => {
    const client = getWhatsAppClient();
    if (!client || !ev.chatId.endsWith("@g.us")) return;
    try {
        await handleGiveawayReaction(ev);
    } catch (error) {
        log.error(`[Groups] Reaction handling failed in ${ev.chatId}: ${error instanceof Error ? error.message : String(error)}`);
    }
};

/** Someone joined / left a group — Invite Tracker counts. */
export const processWhatsAppGroupMembership = async (
    event: "join" | "leave",
    notification: import("whatsapp-web.js").GroupNotification
): Promise<void> => {
    const client = getWhatsAppClient();
    if (!client) return;
    try {
        if (event === "join") {
            await handleInviteJoin(client, notification);
            await handleGroupWelcome(client, notification);
        } else {
            await handleInviteLeave(notification);
        }
    } catch (error) {
        log.error(`[Groups] ${event} handling failed in ${notification.chatId}: ${error instanceof Error ? error.message : String(error)}`);
    }
};
