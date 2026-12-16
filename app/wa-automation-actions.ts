"use server"

// Web side of the automation interface:
//  - config (enabled + JSON) is read and saved through the shared service in server/data/src/automation
//    (the same functions /v1/automations and the automation MCP server use)
//  - anything that runs automation logic (status, preview, send now) is a call to the worker API over loopback

import { revalidatePath } from "next/cache"
import { requireOwner } from "@/lib/require-user"
import { getAuthToken, internalApiUrl } from "@/lib/whatsapp-auth"
import { getDb } from "@/lib/db"
import type { AutomationChannel } from "@/lib/automations/catalog"
import {
    withPromptDefaults,
    type PreviewResult,
    type PreviewTurn,
    type PromptAutomationConfig,
    type WorkerStatus,
} from "@/lib/automations/prompt-based"
import { withFaqDefaults, type FaqConfig, type FaqInput, type FaqPreviewResult, type FaqSession } from "@/lib/automations/faq"
import { withInviteDefaults, type GroupLeaderboard, type InvitePreview, type InviteTrackerConfig } from "@/lib/automations/invite-tracker"
import { withScheduledDefaults, type ScheduledActionsConfig, type ScheduledPreview, type SendNowResult } from "@/lib/automations/scheduled-actions"
import { withGiveawayDefaults, type GiveawayConfig, type GiveawayPreview } from "@/lib/automations/giveaway"
import { withModerationDefaults, type ModerationConfig, type ModerationStatus, type ModerationTestResult } from "@/lib/automations/moderation"
import { withAutomodDefaults, type AutomodConfig, type AutomodStatus, type AutomodTestInput, type AutomodTestResult } from "@/lib/automations/automod"
import { withCommandsDefaults, type CommandPreview, type CommandSession, type CommandsConfig, type Submission } from "@/lib/automations/commands"
import { withEngagementDefaults, type EngagementConfig, type EngagementPreview } from "@/lib/automations/engagement"
import { withLeadCaptureDefaults, type LeadCaptureConfig, type WaLead } from "@/lib/automations/lead-capture"
import { withConversationTagsDefaults, type ConversationTag, type ConversationTagsConfig } from "@/lib/automations/conversation-tags"
import { withBusinessHoursDefaults, type BusinessHoursConfig } from "@/lib/automations/business-hours"
import { withBookingRequestsDefaults, type BookingRequestsConfig, type WaBookingRequest } from "@/lib/automations/booking-requests"
import { withSupportTicketsDefaults, type SupportTicketsConfig, type WaSupportTicket } from "@/lib/automations/support-tickets"
import { withFeedbackRequestsDefaults, type FeedbackRequestsConfig, type WaFeedbackRequest } from "@/lib/automations/feedback-requests"
import { withGroupWelcomeDefaults, type GroupWelcomeConfig } from "@/lib/automations/group-welcome"
import { withDripCampaignsDefaults, type DripCampaignsConfig, type WaDripEnrollment } from "@/lib/automations/drip-campaigns"
import { withAutoTranslationDefaults, type AutoTranslationConfig } from "@/lib/automations/auto-translation"
import { withReEngagementDefaults, type ReEngagementConfig } from "@/lib/automations/re-engagement"
import { withWeeklyDigestDefaults, type WeeklyDigestConfig } from "@/lib/automations/weekly-digest"
import {
    getAutomationSummaryRows,
    readAutomationRow,
    saveAutomationCard,
    setAutomationCardEnabled,
    type AutomationSummary as Summary,
} from "@/server/data/src/automation/cards"
import {
    listLeads,
    setLeadStatus as setLeadStatusService,
    listConversationTags,
    listBookingRequests,
    setBookingRequestStatus as setBookingStatusService,
    listSupportTickets,
    setSupportTicketStatus as setTicketStatusService,
    listFeedbackRequests,
    listDripEnrollments,
    stopDripEnrollment as stopDripService,
    listUnansweredFaqQuestions,
    type UnansweredQuestion as Unanswered,
} from "@/server/data/src/automation/lists"
import { createFlow, updateFlow } from "@/server/data/src/automation/flows"

// The /v1 API runs in this same process: call it over loopback.
const workerUrl = internalApiUrl
const PAGE = "/whatsapp/automation"

async function callWorker<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await getAuthToken()
    if (!token) throw new Error("Could not sign the request to the app's API. Restart Nova Relay; if it keeps happening, run npm run doctor")
    let res: Response
    try {
        res = await fetch(`${workerUrl()}/v1${path}`, {
            ...init,
            cache: "no-store",
            headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        })
    } catch {
        throw new Error(`The app's API did not answer at ${workerUrl()}. Restart Nova Relay and check the server log`)
    }
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body?.message || body?.error || `The app's API returned ${res.status}`)
    return body as T
}

const workerAction = async <T>(path: string, init?: RequestInit): Promise<T | { error: string }> => {
    try {
        return await callWorker<T>(path, init)
    } catch (e) {
        return { error: e instanceof Error ? e.message : "The request to the app's API failed" }
    }
}

/** A saved card row; a read error shows the defaults, as before. */
async function readAutomation(key: string): Promise<{ enabled: boolean; channel: AutomationChannel; config: unknown; updated_at: string | null }> {
    const r = await readAutomationRow(key)
    return r.error === undefined ? r.data : { enabled: false, channel: "web", config: {}, updated_at: null }
}

/** Save through the shared service (same checks as before) and refresh the card's pages. */
async function writeAutomation(key: string, config: unknown, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    const r = await saveAutomationCard(key, config, enabled, channel)
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/${key}`)
    return { success: r.data.message }
}

const listOrEmpty = <T>(r: { data?: T[]; error?: string }): T[] => (r.error === undefined ? r.data ?? [] : [])

const statusAction = (r: { error?: string; message?: string }, path: string, success: string): { success?: string; error?: string } => {
    if (r.error !== undefined) return { error: r.message ?? r.error }
    revalidatePath(path)
    return { success }
}

// ─── Cards ────────────────────────────────────────────────────────────────────

export type AutomationSummary = Summary

export async function getAutomationSummaries(): Promise<AutomationSummary[]> {
    await requireOwner()
    return listOrEmpty(await getAutomationSummaryRows())
}

/** Switch a card on or off (upserts, so a never-saved card switches too: F2, F3). */
export async function setAutomationEnabled(key: string, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const r = await setAutomationCardEnabled(key, enabled, channel)
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/${key}`)
    return { success: r.data.message }
}

/** Conditional flows predate the cards -- enabled lives in automation_settings, not automations.enabled. */
export async function getConditionsBasedState(): Promise<{ enabled: boolean; channel: AutomationChannel }> {
    await requireOwner()
    const [{ data: settings }, row] = await Promise.all([
        getDb().from("automation_settings").select("conditional_enabled").eq("platform", "whatsapp").maybeSingle(),
        readAutomation("conditions_based"),
    ])
    return { enabled: !!settings?.conditional_enabled, channel: row.channel }
}

// ─── Prompt based automation ──────────────────────────────────────────────────

export async function getPromptAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: PromptAutomationConfig; updated_at: string | null }> {
    await requireOwner()
    const row = await readAutomation("prompt_based")
    return { enabled: row.enabled, channel: row.channel, config: withPromptDefaults(row.config), updated_at: row.updated_at }
}

export async function savePromptAutomation(config: PromptAutomationConfig, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return writeAutomation("prompt_based", config, enabled, channel)
}

/** Runs the worker's real decision + AI prompt on the unsaved form state. Sends nothing to WhatsApp. */
export async function previewPromptAutomation(config: PromptAutomationConfig, conversation: PreviewTurn[], testNumber?: string): Promise<PreviewResult | { error: string }> {
    await requireOwner()
    try {
        return await callWorker<PreviewResult>("/automations/prompt-based/preview", {
            method: "POST",
            body: JSON.stringify({ config, conversation: conversation.slice(-20), test_number: testNumber || undefined }),
        })
    } catch (e) {
        return { error: e instanceof Error ? e.message : "Preview failed" }
    }
}

export async function getWorkerStatus(): Promise<WorkerStatus> {
    await requireOwner()
    try {
        return await callWorker<WorkerStatus>("/automations/status")
    } catch (e) {
        return { worker: "offline", error: e instanceof Error ? e.message : "The app's API is offline" }
    }
}

export type RecentReply = {
    id: string
    contact_identifier: string
    reply_type: string
    trigger_text: string | null
    reply_text: string | null
    created_at: string
}

export async function getRecentReplies(limit = 8, types: string[] = ["ai", "fallback", "handover"]): Promise<RecentReply[]> {
    await requireOwner()
    const { data } = await getDb()
        .from("auto_reply_log")
        .select("id, contact_identifier, reply_type, trigger_text, reply_text, created_at")
        .eq("platform", "whatsapp")
        .in("reply_type", types)
        .order("created_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as RecentReply[]
}

// ─── FAQ ──────────────────────────────────────────────────────────────────────

export async function getFaqAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: FaqConfig }> {
    await requireOwner()
    const row = await readAutomation("faq")
    // a never-saved row has config {} — show the sample questions
    const stored = row.config && typeof row.config === "object" && Object.keys(row.config).length ? row.config : null
    return { enabled: row.enabled, channel: row.channel, config: withFaqDefaults(stored) }
}

export async function saveFaqAutomation(config: FaqConfig, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return writeAutomation("faq", config, enabled, channel)
}

/** One step of the FAQ conversation on the worker, using the unsaved form config. */
export async function previewFaq(config: FaqConfig, session: FaqSession | null, input: FaqInput, testNumber?: string): Promise<FaqPreviewResult | { error: string }> {
    await requireOwner()
    try {
        return await callWorker<FaqPreviewResult>("/automations/faq/preview", {
            method: "POST",
            body: JSON.stringify({ config, session, input, test_number: testNumber || undefined }),
        })
    } catch (e) {
        return { error: e instanceof Error ? e.message : "Preview failed" }
    }
}

export type UnansweredQuestion = Unanswered

/** What people asked that the FAQ menu couldn't match, grouped by wording. */
export async function getUnansweredFaqQuestions(limit = 10): Promise<UnansweredQuestion[]> {
    await requireOwner()
    return listOrEmpty(await listUnansweredFaqQuestions(limit))
}

// ─── Invite Tracker ───────────────────────────────────────────────────────────

export async function getInviteTracker(): Promise<{ enabled: boolean; config: InviteTrackerConfig }> {
    await requireOwner()
    const row = await readAutomation("invite_tracker")
    return { enabled: row.enabled, config: withInviteDefaults(row.config) }
}

export async function saveInviteTracker(config: InviteTrackerConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("invite_tracker", config, enabled)
}

export async function previewInviteMessages(config: InviteTrackerConfig) {
    await requireOwner()
    return workerAction<InvitePreview>("/automations/invite-tracker/preview", { method: "POST", body: JSON.stringify({ config }) })
}

export async function getInviteLeaderboards() {
    await requireOwner()
    return workerAction<{ groups: GroupLeaderboard[] }>("/automations/invite-tracker/leaderboard")
}

export async function resetInviteGroup(groupId: string) {
    await requireOwner()
    return workerAction<{ success: boolean }>("/automations/invite-tracker/reset", { method: "POST", body: JSON.stringify({ group_id: groupId }) })
}

// ─── Scheduled actions ────────────────────────────────────────────────────────

export async function getScheduledActions(): Promise<{ enabled: boolean; config: ScheduledActionsConfig }> {
    await requireOwner()
    const row = await readAutomation("scheduled_actions")
    return { enabled: row.enabled, config: withScheduledDefaults(row.config) }
}

export async function saveScheduledActions(config: ScheduledActionsConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("scheduled_actions", config, enabled)
}

export async function previewScheduledActions(config: ScheduledActionsConfig) {
    await requireOwner()
    return workerAction<ScheduledPreview>("/automations/scheduled-actions/preview", { method: "POST", body: JSON.stringify({ config }) })
}

/** Really sends the item on WhatsApp right now (uses the unsaved form version of it). */
export async function sendScheduledNow(config: ScheduledActionsConfig, itemId: string) {
    await requireOwner()
    return workerAction<SendNowResult>("/automations/scheduled-actions/send-now", { method: "POST", body: JSON.stringify({ config, item_id: itemId }) })
}

// ─── WhatsApp groups (for pickers) ────────────────────────────────────────────

export async function listWhatsAppGroups(): Promise<{ groups: Array<{ id: string; name: string }> } | { error: string }> {
    await requireOwner()
    return workerAction<{ groups: Array<{ id: string; name: string }> }>("/groups")
}

// ─── Giveaway ─────────────────────────────────────────────────────────────────

export async function getGiveaways(): Promise<{ enabled: boolean; config: GiveawayConfig }> {
    await requireOwner()
    const row = await readAutomation("giveaway")
    return { enabled: row.enabled, config: withGiveawayDefaults(row.config) }
}

export async function saveGiveaways(config: GiveawayConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("giveaway", config, enabled)
}

export async function previewGiveaways(config: GiveawayConfig) {
    await requireOwner()
    return workerAction<{ items: GiveawayPreview[] }>("/automations/giveaway/preview", { method: "POST", body: JSON.stringify({ config }) })
}

/** Draws winners right now and announces them on WhatsApp. */
export async function endGiveawayNow(config: GiveawayConfig, id: string) {
    await requireOwner()
    return workerAction<{ winners?: Array<{ id: string }> }>("/automations/giveaway/end-now", { method: "POST", body: JSON.stringify({ config, id }) })
}

export async function rerollGiveaway(config: GiveawayConfig, id: string) {
    await requireOwner()
    return workerAction<{ id: string; name?: string }>("/automations/giveaway/reroll", { method: "POST", body: JSON.stringify({ config, id }) })
}

// ─── Quiz, Poll & Daily Challenge ─────────────────────────────────────────────

export async function getEngagement(): Promise<{ enabled: boolean; channel: AutomationChannel; config: EngagementConfig }> {
    await requireOwner()
    const row = await readAutomation("quiz_poll_challenge")
    return { enabled: row.enabled, channel: row.channel, config: withEngagementDefaults(row.config) }
}

export async function saveEngagement(config: EngagementConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("quiz_poll_challenge", config, enabled, channel)
}

export async function previewEngagement(config: EngagementConfig, channel?: AutomationChannel) {
    await requireOwner()
    return workerAction<EngagementPreview>("/automations/engagement/preview", { method: "POST", body: JSON.stringify({ config, channel }) })
}

/** Posts the activity right now in its groups. Real messages. */
export async function postActivityNow(config: EngagementConfig, id: string, channel?: AutomationChannel) {
    await requireOwner()
    return workerAction<{ posted: number }>("/automations/engagement/post-now", { method: "POST", body: JSON.stringify({ config, id, channel }) })
}

// ─── Hate speech & violence prevention ────────────────────────────────────────

export async function getModeration(): Promise<{ enabled: boolean; config: ModerationConfig }> {
    await requireOwner()
    const row = await readAutomation("hate_speech_prevention")
    return { enabled: row.enabled, config: withModerationDefaults(row.config) }
}

export async function saveModeration(config: ModerationConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("hate_speech_prevention", config, enabled)
}

/** Checks a sample message against the unsaved config on the worker. Nothing is deleted. */
export async function testModeration(config: ModerationConfig, text: string) {
    await requireOwner()
    return workerAction<ModerationTestResult>("/automations/moderation/test", { method: "POST", body: JSON.stringify({ config, text }) })
}

export async function getModerationStatus(config: ModerationConfig) {
    await requireOwner()
    return workerAction<ModerationStatus>("/automations/moderation/status", { method: "POST", body: JSON.stringify({ config }) })
}

// ─── Automod in groups ────────────────────────────────────────────────────────

export async function getAutomod(): Promise<{ enabled: boolean; config: AutomodConfig }> {
    await requireOwner()
    const row = await readAutomation("automod")
    return { enabled: row.enabled, config: withAutomodDefaults(row.config) }
}

export async function saveAutomod(config: AutomodConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("automod", config, enabled)
}

/** Checks a sample message against the unsaved config on the worker. Nothing is deleted. */
export async function testAutomod(config: AutomodConfig, input: AutomodTestInput) {
    await requireOwner()
    return workerAction<AutomodTestResult>("/automations/automod/test", { method: "POST", body: JSON.stringify({ config, ...input }) })
}

export async function getAutomodStatus(config: AutomodConfig) {
    await requireOwner()
    return workerAction<AutomodStatus>("/automations/automod/status", { method: "POST", body: JSON.stringify({ config }) })
}

// ─── Command based ────────────────────────────────────────────────────────────

export async function getCommands(): Promise<{ enabled: boolean; channel: AutomationChannel; config: CommandsConfig }> {
    await requireOwner()
    const row = await readAutomation("command_based")
    return { enabled: row.enabled, channel: row.channel, config: withCommandsDefaults(row.config) }
}

export async function saveCommands(config: CommandsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("command_based", config, enabled, channel)
}

/** One chat step on the worker with the unsaved config. Nothing is sent, saved or posted. */
export async function previewCommands(config: CommandsConfig, session: CommandSession | null, text: string, opts: { asAdmin: boolean; inGroup: boolean }) {
    await requireOwner()
    return workerAction<CommandPreview>("/automations/commands/preview", {
        method: "POST",
        body: JSON.stringify({ config, session, text, as_admin: opts.asAdmin, in_group: opts.inGroup }),
    })
}

export async function getSubmissions() {
    await requireOwner()
    return workerAction<{ submissions: Submission[] }>("/automations/commands/submissions")
}

// ─── Lead capture ─────────────────────────────────────────────────────────────

export async function getLeadCaptureAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: LeadCaptureConfig }> {
    await requireOwner()
    const row = await readAutomation("lead_capture")
    return { enabled: row.enabled, channel: row.channel, config: withLeadCaptureDefaults(row.config) }
}

export async function saveLeadCaptureAutomation(config: LeadCaptureConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("lead_capture", config, enabled, channel)
}

/** Captured leads, most recently updated first. */
export async function getLeads(limit = 50): Promise<WaLead[]> {
    await requireOwner()
    return listOrEmpty(await listLeads({ limit }))
}

export async function setLeadStatus(id: string, status: WaLead["status"]): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return statusAction(await setLeadStatusService(id, status), `${PAGE}/lead_capture`, "Updated")
}

// ─── Sentiment & intent tagging ─────────────────────────────────────────────────

export async function getConversationTagsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: ConversationTagsConfig }> {
    await requireOwner()
    const row = await readAutomation("conversation_tags")
    return { enabled: row.enabled, channel: row.channel, config: withConversationTagsDefaults(row.config) }
}

export async function saveConversationTagsAutomation(config: ConversationTagsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("conversation_tags", config, enabled, channel)
}

/** Tagged conversations, newest first. */
export async function getConversationTags(limit = 50): Promise<ConversationTag[]> {
    await requireOwner()
    return listOrEmpty(await listConversationTags({ limit }))
}

// ─── Business hours ──────────────────────────────────────────────────────────────

export async function getBusinessHoursAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: BusinessHoursConfig }> {
    await requireOwner()
    const row = await readAutomation("business_hours")
    return { enabled: row.enabled, channel: row.channel, config: withBusinessHoursDefaults(row.config) }
}

export async function saveBusinessHoursAutomation(config: BusinessHoursConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("business_hours", config, enabled, channel)
}

// ─── Booking requests ────────────────────────────────────────────────────────────

export async function getBookingRequestsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: BookingRequestsConfig }> {
    await requireOwner()
    const row = await readAutomation("booking_requests")
    return { enabled: row.enabled, channel: row.channel, config: withBookingRequestsDefaults(row.config) }
}

export async function saveBookingRequestsAutomation(config: BookingRequestsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("booking_requests", config, enabled, channel)
}

/** Captured booking requests, newest first. */
export async function getBookingRequests(limit = 50): Promise<WaBookingRequest[]> {
    await requireOwner()
    return listOrEmpty(await listBookingRequests({ limit }))
}

export async function setBookingRequestStatus(id: string, status: WaBookingRequest["status"]): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return statusAction(await setBookingStatusService(id, status), `${PAGE}/booking_requests`, "Updated")
}

// ─── Support tickets ─────────────────────────────────────────────────────────────

export async function getSupportTicketsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: SupportTicketsConfig }> {
    await requireOwner()
    const row = await readAutomation("support_tickets")
    return { enabled: row.enabled, channel: row.channel, config: withSupportTicketsDefaults(row.config) }
}

export async function saveSupportTicketsAutomation(config: SupportTicketsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("support_tickets", config, enabled, channel)
}

/** Tickets, newest first. */
export async function getSupportTickets(limit = 50): Promise<WaSupportTicket[]> {
    await requireOwner()
    return listOrEmpty(await listSupportTickets({ limit }))
}

export async function setSupportTicketStatus(id: string, status: WaSupportTicket["status"]): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return statusAction(await setTicketStatusService(id, status), `${PAGE}/support_tickets`, "Updated")
}

// ─── Feedback requests ───────────────────────────────────────────────────────────

export async function getFeedbackRequestsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: FeedbackRequestsConfig }> {
    await requireOwner()
    const row = await readAutomation("feedback_requests")
    return { enabled: row.enabled, channel: row.channel, config: withFeedbackRequestsDefaults(row.config) }
}

export async function saveFeedbackRequestsAutomation(config: FeedbackRequestsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("feedback_requests", config, enabled, channel)
}

/** Feedback responses, newest first. */
export async function getFeedbackRequests(limit = 50): Promise<WaFeedbackRequest[]> {
    await requireOwner()
    return listOrEmpty(await listFeedbackRequests({ limit }))
}

// ─── Group welcome ───────────────────────────────────────────────────────────────

export async function getGroupWelcome(): Promise<{ enabled: boolean; config: GroupWelcomeConfig }> {
    await requireOwner()
    const row = await readAutomation("group_welcome")
    return { enabled: row.enabled, config: withGroupWelcomeDefaults(row.config) }
}

export async function saveGroupWelcome(config: GroupWelcomeConfig, enabled: boolean) {
    await requireOwner()
    return writeAutomation("group_welcome", config, enabled)
}

// ─── Drip campaigns ───────────────────────────────────────────────────────────────

export async function getDripCampaignsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: DripCampaignsConfig }> {
    await requireOwner()
    const row = await readAutomation("drip_campaigns")
    return { enabled: row.enabled, channel: row.channel, config: withDripCampaignsDefaults(row.config) }
}

export async function saveDripCampaignsAutomation(config: DripCampaignsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("drip_campaigns", config, enabled, channel)
}

/** Enrollments, most recently enrolled first. */
export async function getDripEnrollments(limit = 50): Promise<WaDripEnrollment[]> {
    await requireOwner()
    return listOrEmpty(await listDripEnrollments({ limit }))
}

export async function stopDripEnrollment(id: string): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    return statusAction(await stopDripService(id), `${PAGE}/drip_campaigns`, "Stopped")
}

// ─── AI builder (conditional flows) ──────────────────────────────────────────────

export type BuilderStep = { id: string; message: string; options: Array<{ match: string[]; next_step: string | null }>; fallback_step: string | null }
export type BuilderProposal = { name: string; trigger_keywords: string[]; steps: BuilderStep[]; summary: string }
export type BuilderUsage = { input_tokens: number; output_tokens: number; cost_usd: number }

/** Asks the worker's AI builder for a flow (or an edit of `current`). Nothing is saved. */
export async function askFlowBuilder(prompt: string, current?: Omit<BuilderProposal, "summary">): Promise<{ proposal: BuilderProposal; usage: BuilderUsage } | { error: string }> {
    await requireOwner()
    return workerAction<{ proposal: BuilderProposal; usage: BuilderUsage }>("/automations/ai-builder/generate", {
        method: "POST",
        body: JSON.stringify({ prompt, current }),
    })
}

/** Saves an accepted proposal as a new WhatsApp flow. */
export async function createFlowFromProposal(p: BuilderProposal): Promise<{ success?: string; error?: string; id?: string }> {
    await requireOwner()
    const r = await createFlow({ name: p.name, description: p.summary, trigger_keywords: p.trigger_keywords, steps: p.steps, is_active: true })
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`${PAGE}/conditions_based`)
    return { success: `Created "${p.name}"`, id: r.data.id }
}

/** Replaces an existing flow's name, triggers and steps with an accepted proposal. */
export async function applyProposalToFlow(flowId: string, p: BuilderProposal): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const r = await updateFlow(flowId, { name: p.name, description: p.summary, trigger_keywords: p.trigger_keywords, steps: p.steps })
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`${PAGE}/conditions_based`)
    return { success: `Updated "${p.name}"` }
}

// ─── Auto translation ─────────────────────────────────────────────────────────────

export async function getAutoTranslationAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: AutoTranslationConfig }> {
    await requireOwner()
    const row = await readAutomation("auto_translation")
    return { enabled: row.enabled, channel: row.channel, config: withAutoTranslationDefaults(row.config) }
}

export async function saveAutoTranslationAutomation(config: AutoTranslationConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("auto_translation", config, enabled, channel)
}

// ─── Re-engagement ────────────────────────────────────────────────────────────────

export async function getReEngagementAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: ReEngagementConfig }> {
    await requireOwner()
    const row = await readAutomation("re_engagement")
    return { enabled: row.enabled, channel: row.channel, config: withReEngagementDefaults(row.config) }
}

export async function saveReEngagementAutomation(config: ReEngagementConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("re_engagement", config, enabled, channel)
}

// ─── Weekly digest ────────────────────────────────────────────────────────────────

export async function getWeeklyDigestAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: WeeklyDigestConfig }> {
    await requireOwner()
    const row = await readAutomation("weekly_digest")
    return { enabled: row.enabled, channel: row.channel, config: withWeeklyDigestDefaults(row.config) }
}

export async function saveWeeklyDigestAutomation(config: WeeklyDigestConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireOwner()
    return writeAutomation("weekly_digest", config, enabled, channel)
}
