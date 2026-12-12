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
    getStoredChatHistory,
    type ConditionalFlow,
    type ConditionalFlowStep,
} from "../../supabase";
import { supabaseAdmin as supabase } from "../../config";
import { syncAndGetChatHistory } from "./chatHistory";
import { fetchConversationSummary, refreshConversationSummary } from "./conversationSummary";
import { webSender, metaSender, markSeen, recallMenu, loadMetaConfig, type ChatSender } from "../../channels";
import { markRead } from "../../channels/meta/api";
import type { MetaIncoming } from "../../channels/meta/webhook";
import { recordMetaIncoming } from "../../inbox";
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
import { loadPromptAutomation, gateFor, decide, isAiPaused, pauseAi, generateReply } from "../../automations/prompt-based";

// ---------------------------------------------------------------------------
// Opt-out keywords
// ---------------------------------------------------------------------------

const OPT_OUT_KEYWORDS = ["stop", "unsubscribe", "opt out", "optout", "cancel", "quit", "end"];
const OPT_OUT_ACK = "You have been unsubscribed. You will no longer receive automated messages from us.";

const isOptOutRequest = (text: string): boolean => {
    const norm = text.toLowerCase().trim();
    return OPT_OUT_KEYWORDS.some((kw) => norm === kw || norm.startsWith(kw + " "));
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const normalise = (text: string) => text.toLowerCase().trim();

const matchesKeywords = (body: string, keywords: string[]): boolean => {
    const normalBody = normalise(body);
    return keywords.some((kw) => normalBody.includes(normalise(kw)));
};

const findStep = (flow: ConditionalFlow, stepId: string): ConditionalFlowStep | undefined =>
    flow.steps.find((s) => s.id === stepId);

const resolveNextStep = (step: ConditionalFlowStep, reply: string): string | null => {
    const normalReply = normalise(reply);
    for (const option of step.options) {
        if (option.match.some((m) => normalReply.includes(normalise(m)))) {
            return option.next_step;
        }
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
    /** which connection the message arrived on; defaults to the QR-linked number */
    sender?: ChatSender;
    /** the incoming message id (for quoting / reacting on channels that support it) */
    messageId?: string;
}

/**
 * Processes an incoming WhatsApp DM through the automation engine. Every card runs
 * only on the channel it is switched to (automations.channel), so a card set to
 * "Meta API" ignores messages from the QR-linked number and vice versa.
 *
 * Production guards:
 *  - Opt-out:  STOP/unsubscribe → ACK + mark opted-out permanently
 *  - Dedup:    inbox row already has auto_replied_at → skip
 *  - Logging:  every reply written to auto_reply_log
 *
 * Priority: commands → FAQ → conditional flows → (Meta: quiz/poll/challenge) → AI reply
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

        const engagementHere = sender.channel === "meta" && !!options.messageId;
        if (!aiEnabled && !conditionalEnabled && !faqEnabled && !commandsEnabled && !leadCaptureEnabled && !conversationTagsEnabled && !businessHoursEnabled && !bookingRequestsEnabled && !supportTicketsEnabled && !feedbackRequestsEnabled && !dripCampaignsEnabled && !autoTranslationEnabled && !engagementHere) {
            addDebugStep(env.debugModeOn, trace, "Feature Flags", "SKIP — nothing is on for this channel");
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

        // ── Business hours ────────────────────────────────────────────────────
        // Outside hours this sends the away message and owns the chat -- no AI/FAQ/commands
        // reply on top of it. Checked before the passive taps below so a closed business
        // doesn't also burn an extraction call on messages it's about to short-circuit.
        if (businessHoursEnabled) {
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
        if (feedbackRequestsEnabled) {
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

        // ── Dedup guard ───────────────────────────────────────────────────────
        if (inboxMessageId) {
            try {
                const { data } = await supabase
                    .from("whatsapp_inbox_messages")
                    .select("auto_replied_at")
                    .eq("id", inboxMessageId)
                    .single();
                if ((data as any)?.auto_replied_at) {
                    addDebugStep(env.debugModeOn, trace, "Dedup Guard", "SKIP — message already auto-replied", { auto_replied_at: (data as any).auto_replied_at });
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
            const activeSession = await getActiveFlowSession("whatsapp", from);

            if (activeSession) {
                addDebugStep(env.debugModeOn, trace, "Flow Session", "FOUND active session", { flow_id: activeSession.flow_id, current_step_id: activeSession.current_step_id });
                const flows = await getConditionalFlows("whatsapp");
                const flow = flows.find((f) => f.id === activeSession.flow_id);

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

                        if (nextStepId === null) {
                            addDebugStep(env.debugModeOn, trace, "Flow End", "No next step — ending session");
                            log.info(`[AutoFlow] No next step for ${from}, ending session`);
                            await endFlowSession("whatsapp", from);
                            trace.outcome = "skipped";
                            writeDebugReport(env.debugModeOn, trace);
                            return;
                        }
                        const nextStep = findStep(flow, nextStepId);
                        if (!nextStep) {
                            addDebugStep(env.debugModeOn, trace, "Next Step Lookup", "WARN — next step ID not found in flow, ending session", { nextStepId });
                            await endFlowSession("whatsapp", from);
                            trace.outcome = "skipped";
                            writeDebugReport(env.debugModeOn, trace);
                            return;
                        }
                        addDebugStep(env.debugModeOn, trace, "Send Conditional Reply", "SENDING", { message: nextStep.message.slice(0, 100) });
                        await sendAutoReply(sender, from, body, inboxMessageId, nextStep.message, "conditional_flow", flow.id, nextStepId);
                        addDebugStep(env.debugModeOn, trace, "Send Conditional Reply", "SENT ✅");

                        if (!nextStep.options || nextStep.options.length === 0) {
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
                    if (firstStep.options && firstStep.options.length > 0) {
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

        // ── 1b. Quiz / poll / daily challenge replies (Meta: activities run in DMs) ──
        if (engagementHere) {
            const used = await handleEngagementMessage(sender, { chatId: from, senderId: from, senderName, body, messageId: options.messageId! });
            addDebugStep(env.debugModeOn, trace, "Engagement", used ? "handled" : "not an activity reply");
            if (used) {
                if (inboxMessageId) await markWAMessageAutoReplied(inboxMessageId);
                trace.outcome = "sent";
                writeDebugReport(env.debugModeOn, trace);
                return;
            }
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
                }
                // web: read the live chat (includes replies typed on the phone); Meta: what the webhook/sender stored
                const [history, conversationSummary] = await Promise.all([
                    sender.channel === "meta" ? getStoredChatHistory(from, "meta", 20) : syncAndGetChatHistory(from, 20),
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

                if (result.text) {
                    await sendAutoReply(sender, from, body, inboxMessageId, result.text, "ai");
                    log.success(`[AutoAI] Reply sent to ${from} (${sender.channel})`);
                    refreshConversationSummary(from, history).catch(() => {});
                    trace.outcome = "sent";
                } else if (cfg.fallback_mode === "reply" && cfg.fallback_message.trim()) {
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
        if (chatId.endsWith("@g.us") || sender.channel === "meta") {
            // quiz / poll menus are ours when a link exists; on Meta an FAQ menu may match instead
            if (await handleEngagementVote(pollMessageId, voterId, options, voterName)) return;
            if (chatId.endsWith("@g.us")) return;
        }
        if (!options[0] || (await isContactOptedOut("whatsapp", chatId))) return;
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
        // passive, never consumes the message -- translation runs alongside whichever
        // automation below also handles it
        void translateIncoming(sender, ev.chatId, ev.body, true);
        // first automation that uses the message wins; a removed message goes nowhere else
        (await handleModerationMessage(client, ev)) ||
            (await handleAutomodMessage(client, ev)) ||
            (await handleCommandMessage(sender, { chatId: ev.chatId, senderId: ev.senderId, senderName: ev.senderName, body: ev.body, isGroup: true })) ||
            (await handleGiveawayMessage(client, ev)) ||
            (await handleEngagementMessage(sender, { chatId: ev.chatId, senderId: ev.senderId, senderName: ev.senderName, body: ev.body, messageId: ev.msg.id._serialized })) ||
            (await handleInviteCommand(client, ev.chatId, ev.senderId, ev.body));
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

// ---------------------------------------------------------------------------
// Meta Cloud API entry point
// ---------------------------------------------------------------------------

/** Ignore webhook replays older than this (e.g. delivered again after a restart). */
const META_MAX_AGE_S = 10 * 60;

/**
 * One incoming message from the Meta webhook. Stores it, remembers the contact for
 * the 24h window, then runs the same DM pipeline as the QR-linked number — with the
 * Meta sender, so only cards switched to "Meta API" answer.
 */
export const processMetaIncoming = async (ev: MetaIncoming): Promise<void> => {
    const sender = metaSender();
    const ageS = Math.floor(Date.now() / 1000) - ev.timestamp;
    try {
        await markSeen(ev.chatId, ev.name);

        const text = ev.kind === "text" ? ev.text : ev.kind === "media" ? ev.caption : ev.kind === "menu_reply" ? `[tap] ${ev.title}` : "";
        const cfg = await loadMetaConfig();
        // inbox row first (media is pulled into Storage here), then the read receipt
        await recordMetaIncoming(ev, cfg).catch((e) => log.error(`[meta] inbox ${ev.id}: ${e instanceof Error ? e.message : e}`));
        markRead(cfg, ev.id).catch(() => {});

        if (ageS > META_MAX_AGE_S) {
            log.info(`[meta] Skipping automation for old message ${ev.id} (${ageS}s)`);
            return;
        }

        if (ev.kind === "menu_reply") {
            // row ids are option indexes; the stored menu gives back the full label
            const menu = ev.menuMessageId ? await recallMenu(ev.menuMessageId) : null;
            const idx = Number(ev.rowId);
            const label = (menu && Number.isInteger(idx) ? menu.labels[idx] : undefined) ?? ev.title;
            if (menu && ev.menuMessageId) {
                await processWhatsAppPollVote(ev.chatId, ev.menuMessageId, ev.chatId, [label], sender, ev.name);
                return;
            }
            // not a menu we know (expired) — treat the label as typed text
            await processWhatsAppAutomation(ev.chatId, label, undefined, ev.name, { sender, messageId: ev.id });
            return;
        }

        if (text.trim()) {
            await processWhatsAppAutomation(ev.chatId, text, undefined, ev.name, { sender, messageId: ev.id });
        }
    } catch (error) {
        log.error(`[meta] Incoming ${ev.id} from ${ev.chatId}: ${error instanceof Error ? error.message : String(error)}`);
    }
};
