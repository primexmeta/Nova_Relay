"use server"

// Web side of the automation interface:
//  - config (enabled + JSON) is saved to the `automations` table — the worker reads it
//  - anything that runs automation logic (status, preview) is a call to the worker API
// No automation logic lives here.

import { createClient, SupabaseClient } from "@supabase/supabase-js"
import { requireWorkspace } from "@/lib/workspace"
import { workspaceAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache"
import { requireUser } from "@/lib/require-user"
import { getAuthToken } from "@/lib/whatsapp-auth"
import { getCatalogItem, supportsChannel, CHANNEL_LABEL, type AutomationChannel } from "@/lib/automations/catalog"
import { withMetaApiDefaults, type MetaApiSettings, type MetaApiTestResult } from "@/lib/automations/meta-api"
import {
    withPromptDefaults,
    type PreviewResult,
    type PreviewTurn,
    type PromptAutomationConfig,
    type WorkerStatus,
} from "@/lib/automations/prompt-based"
import {
    MAX_DEPTH,
    MAX_LABEL_LENGTH,
    MAX_QUESTIONS_PER_MENU,
    withFaqDefaults,
    type FaqConfig,
    type FaqInput,
    type FaqNode,
    type FaqPreviewResult,
    type FaqSession,
} from "@/lib/automations/faq"
import { withInviteDefaults, type GroupLeaderboard, type InvitePreview, type InviteTrackerConfig } from "@/lib/automations/invite-tracker"
import {
    MAX_ITEMS,
    MAX_RECIPIENTS,
    withScheduledDefaults,
    type ScheduledActionsConfig,
    type ScheduledPreview,
    type SendNowResult,
} from "@/lib/automations/scheduled-actions"
import { MAX_GIVEAWAYS, MAX_WINNERS, withGiveawayDefaults, type GiveawayConfig, type GiveawayPreview } from "@/lib/automations/giveaway"
import { MAX_WORDS, withModerationDefaults, type ModerationConfig, type ModerationStatus, type ModerationTestResult } from "@/lib/automations/moderation"
import { MAX_LIST, withAutomodDefaults, type AutomodConfig, type AutomodStatus, type AutomodTestInput, type AutomodTestResult } from "@/lib/automations/automod"
import {
    MAX_COMMANDS,
    MAX_STEPS,
    RESERVED,
    slug,
    withCommandsDefaults,
    type CommandPreview,
    type CommandSession,
    type CommandsConfig,
    type Submission,
} from "@/lib/automations/commands"
import { MAX_ACTIVITIES, MAX_OPTIONS, withEngagementDefaults, type EngagementConfig, type EngagementPreview } from "@/lib/automations/engagement"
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

// Workspace-pinned service-role client: see lib/supabase/admin.ts
const adminClient = (): SupabaseClient => workspaceAdmin()

const workerUrl = () => (process.env.NEXT_PUBLIC_WORKER_URL || "http://localhost:3001").replace(/\/+$/, "")
const PAGE = "/whatsapp/automation"

async function callWorker<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await getAuthToken()
    if (!token) throw new Error("Could not authenticate with the worker — check WhatsApp API settings")
    let res: Response
    try {
        res = await fetch(`${workerUrl()}/v1${path}`, {
            ...init,
            cache: "no-store",
            headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        })
    } catch {
        throw new Error(`Worker is not reachable at ${workerUrl()}`)
    }
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body?.error || `Worker returned ${res.status}`)
    return body as T
}

// ─── Cards ────────────────────────────────────────────────────────────────────

export type AutomationSummary = { key: string; enabled: boolean; channel: AutomationChannel; updated_at: string | null }

const channelOf = (v: unknown): AutomationChannel => (v === "meta" ? "meta" : "web")

export async function getAutomationSummaries(): Promise<AutomationSummary[]> {
    await requireUser()
    const supabase = adminClient()
    const [{ data: rows }, { data: settings }] = await Promise.all([
        supabase.from("automations").select("key, enabled, channel, updated_at"),
        supabase.from("automation_settings").select("conditional_enabled, updated_at").eq("platform", "whatsapp").maybeSingle(),
    ])
    const list = ((rows ?? []) as Array<{ key: string; enabled: boolean; channel: unknown; updated_at: string | null }>)
        .filter(r => !!getCatalogItem(r.key)) // 'meta_api' is the connection row, not a card
        .map(r => ({ ...r, channel: channelOf(r.channel) }))
    // Conditional flows predate the cards; their switch still lives in automation_settings.
    return list.map(r => r.key === "conditions_based"
        ? { ...r, enabled: !!settings?.conditional_enabled, updated_at: settings?.updated_at ?? r.updated_at }
        : r)
}

/**
 * Switch a card on for one channel (or off). A card runs on exactly one channel,
 * so turning on "Meta API" turns "WhatsApp Web" off and vice versa.
 */
export async function setAutomationEnabled(key: string, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const item = getCatalogItem(key)
    if (!item) return { error: "Unknown automation" }
    if (item.status !== "ready") return { error: `${item.title} is coming soon` }
    const problem = await channelProblem(key, enabled, channel)
    if (problem) return { error: problem }

    const supabase = adminClient()
    const patch: Record<string, unknown> = channel ? { channel } : {}
    const { error } = key === "conditions_based"
        ? await supabase.from("automation_settings").update({ conditional_enabled: enabled, updated_at: new Date().toISOString() }).eq("platform", "whatsapp")
        : await supabase.from("automations").update({ enabled, ...patch }).eq("key", key)
    if (!error && key === "conditions_based" && channel) await supabase.from("automations").update({ channel }).eq("key", key)

    if (error) return { error: error.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/${key}`)
    return { success: `${item.title} ${enabled ? `enabled on ${CHANNEL_LABEL[channel ?? "web"]}` : "disabled"}` }
}

/** Conditional flows predate the cards -- enabled lives in automation_settings, not automations.enabled. */
export async function getConditionsBasedState(): Promise<{ enabled: boolean; channel: AutomationChannel }> {
    await requireUser()
    const supabase = adminClient()
    const [{ data: row }, { data: settings }] = await Promise.all([
        supabase.from("automations").select("channel").eq("key", "conditions_based").maybeSingle(),
        supabase.from("automation_settings").select("conditional_enabled").eq("platform", "whatsapp").maybeSingle(),
    ])
    return { enabled: !!settings?.conditional_enabled, channel: channelOf(row?.channel) }
}

/** Shared check before a card is saved as enabled on a channel. */
async function channelProblem(key: string, enabled: boolean, channel: AutomationChannel | undefined): Promise<string | null> {
    if (!channel) return null
    if (!supportsChannel(key, channel)) return `${getCatalogItem(key)?.title ?? key} can\u2019t run on ${CHANNEL_LABEL[channel]}`
    if (enabled && channel === "meta" && !(await metaConnectionSaved())) return "Connect the Meta API first (Meta API connection on the automation page)"
    return null
}

// ─── Meta API connection ──────────────────────────────────────────────────────

const META_KEY = "meta_api"

async function metaConnectionSaved(): Promise<boolean> {
    const { data } = await adminClient().from("automations").select("config").eq("key", META_KEY).maybeSingle()
    const c = withMetaApiDefaults(data?.config)
    return !!c.phone_number_id && !!c.access_token
}

/** The saved Cloud API connection; the access token is only hinted, never sent back in full. */
export async function getMetaApiSettings(): Promise<MetaApiSettings> {
    await requireUser()
    const { data } = await adminClient().from("automations").select("config").eq("key", META_KEY).maybeSingle()
    const c = withMetaApiDefaults(data?.config)
    return {
        phone_number_id: c.phone_number_id,
        verify_token: c.verify_token,
        graph_version: c.graph_version,
        access_token: "",
        access_token_hint: c.access_token ? `\u2026${c.access_token.slice(-6)}` : "",
        app_secret: "",
        app_secret_set: !!c.app_secret,
    }
}

/** Saves the connection. Empty token / secret fields keep what is already stored. */
export async function saveMetaApiSettings(input: MetaApiSettings): Promise<{ success?: string; error?: string }> {
    // credentials, branding and rate limits belong to the workspace's admins and owner, not to every member
    await requireWorkspace("admin")
    await requireUser()
    const supabase = adminClient()
    const { data } = await supabase.from("automations").select("config").eq("key", META_KEY).maybeSingle()
    const prev = withMetaApiDefaults(data?.config)
    const version = String(input.graph_version ?? "").trim()
    const next = {
        phone_number_id: String(input.phone_number_id ?? "").replace(/\D/g, ""),
        access_token: String(input.access_token ?? "").trim() || prev.access_token,
        verify_token: String(input.verify_token ?? "").trim(),
        app_secret: input.clear_app_secret ? "" : String(input.app_secret ?? "").trim() || prev.app_secret,
        graph_version: /^v\d+\.\d+$/.test(version) ? version : prev.graph_version || "v22.0",
    }
    if (!next.phone_number_id) return { error: "Phone number id is required" }
    if (!next.access_token) return { error: "Access token is required" }
    if (!next.verify_token) return { error: "Verify token is required (any secret word; paste the same one in the Meta webhook settings)" }
    const { error } = await supabase.from("automations").upsert({ key: META_KEY, platform: "whatsapp", enabled: false, channel: "meta", config: next })
    if (error) return { error: error.message }
    revalidatePath(PAGE)
    return { success: "Meta API connection saved" }
}

/** Asks the worker to read the phone number from the Graph API with the given (unsaved) details. */
export async function testMetaApi(input?: MetaApiSettings): Promise<MetaApiTestResult> {
    await requireUser()
    let config: Record<string, string> | undefined
    if (input) {
        const { data } = await adminClient().from("automations").select("config").eq("key", META_KEY).maybeSingle()
        const prev = withMetaApiDefaults(data?.config)
        config = {
            phone_number_id: String(input.phone_number_id ?? "").replace(/\D/g, ""),
            access_token: String(input.access_token ?? "").trim() || prev.access_token,
            graph_version: String(input.graph_version ?? "").trim() || prev.graph_version,
        }
    }
    try {
        return await callWorker<MetaApiTestResult>("/automations/meta/test", { method: "POST", body: JSON.stringify({ config }) })
    } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "Test failed" }
    }
}

/** Where Meta must send webhooks: the worker public URL + /v1/meta/webhook. */
export async function getMetaWebhookUrl(): Promise<string> {
    await requireUser()
    return `${workerUrl()}/v1/meta/webhook`
}

// ─── Prompt based automation ──────────────────────────────────────────────────

export async function getPromptAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: PromptAutomationConfig; updated_at: string | null }> {
    await requireUser()
    const { data } = await adminClient()
        .from("automations")
        .select("enabled, channel, config, updated_at")
        .eq("key", "prompt_based")
        .maybeSingle()
    return { enabled: !!data?.enabled, channel: channelOf(data?.channel), config: withPromptDefaults(data?.config), updated_at: data?.updated_at ?? null }
}

const cleanList = (v: unknown) =>
    Array.isArray(v) ? Array.from(new Set(v.map(x => String(x).trim()).filter(Boolean))).slice(0, 200) : []

export async function savePromptAutomation(
    config: PromptAutomationConfig,
    enabled: boolean,
    channel?: AutomationChannel
): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const c = withPromptDefaults(config)
    if (enabled && !c.system_prompt.trim()) return { error: "Add a business prompt before enabling the automation" }
    const channelIssue = await channelProblem("prompt_based", enabled, channel)
    if (channelIssue) return { error: channelIssue }
    if (c.system_prompt.length > 20_000 || c.knowledge_base.length > 50_000) return { error: "Prompt or knowledge base is too long" }

    const clean: PromptAutomationConfig = {
        ...c,
        allowed_topics: cleanList(c.allowed_topics),
        restricted_topics: cleanList(c.restricted_topics),
        excluded_numbers: cleanList(c.excluded_numbers),
        reply_delay_seconds: Math.min(300, Math.max(0, Math.round(Number(c.reply_delay_seconds) || 0))),
        handover: {
            ...c.handover,
            keywords: cleanList(c.handover.keywords),
            pause_hours: Math.min(720, Math.max(0, Number(c.handover.pause_hours) || 0)),
        },
    }

    const { error } = await adminClient()
        .from("automations")
        .upsert({ key: "prompt_based", platform: "whatsapp", enabled, config: clean, ...(channel ? { channel } : {}) })
    if (error) return { error: error.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/prompt_based`)
    return { success: "Prompt automation saved" }
}

/** Runs the worker's real decision + AI prompt on the unsaved form state. Sends nothing to WhatsApp. */
export async function previewPromptAutomation(
    config: PromptAutomationConfig,
    conversation: PreviewTurn[],
    testNumber?: string
): Promise<PreviewResult | { error: string }> {
    await requireUser()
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
    await requireUser()
    try {
        return await callWorker<WorkerStatus>("/automations/status")
    } catch (e) {
        return { worker: "offline", error: e instanceof Error ? e.message : "Worker offline" }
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
    await requireUser()
    const { data } = await adminClient()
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
    await requireUser()
    const { data } = await adminClient()
        .from("automations")
        .select("enabled, channel, config")
        .eq("key", "faq")
        .maybeSingle()
    // a never-saved row has config {} — show the sample questions
    const stored = data?.config && Object.keys(data.config).length ? data.config : null
    return { enabled: !!data?.enabled, channel: channelOf(data?.channel), config: withFaqDefaults(stored) }
}

/** Returns an error message for the first problem in the question tree, or null. */
function validateTree(nodes: FaqNode[], depth: number, path: string): string | null {
    if (nodes.length > MAX_QUESTIONS_PER_MENU) return `${path}: max ${MAX_QUESTIONS_PER_MENU} questions per menu`
    if (depth > MAX_DEPTH) return `${path}: max ${MAX_DEPTH} levels of follow-up questions`
    const seen = new Set<string>()
    for (const [i, n] of nodes.entries()) {
        const label = `${path} › question ${i + 1}`
        const q = n.question.trim()
        if (!q) return `${label} is empty`
        if (q.length > MAX_LABEL_LENGTH) return `${label} is longer than ${MAX_LABEL_LENGTH} characters`
        if (seen.has(q.toLowerCase())) return `${path} has the question "${q}" twice`
        seen.add(q.toLowerCase())
        if (!n.answer.trim()) return `Add an answer for "${q}"`
        const child = validateTree(n.children, depth + 1, `"${q}"`)
        if (child) return child
    }
    return null
}

export async function saveFaqAutomation(config: FaqConfig, enabled: boolean, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const c = withFaqDefaults(config)
    if (enabled && c.questions.length === 0) return { error: "Add at least one question before enabling FAQ" }
    const channelIssue = await channelProblem("faq", enabled, channel)
    if (channelIssue) return { error: channelIssue }
    const problem = validateTree(c.questions, 1, "Main menu")
    if (problem) return { error: problem }
    if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { error: "Add at least one trigger keyword" }

    const clean: FaqConfig = {
        ...c,
        trigger_keywords: cleanList(c.trigger_keywords),
        excluded_numbers: cleanList(c.excluded_numbers),
        session_timeout_minutes: Math.min(1440, Math.max(1, Math.round(Number(c.session_timeout_minutes) || 30))),
        human_option: { ...c.human_option, pause_hours: Math.min(720, Math.max(0, Number(c.human_option.pause_hours) || 0)) },
    }
    const { error } = await adminClient()
        .from("automations")
        .upsert({ key: "faq", platform: "whatsapp", enabled, config: clean, ...(channel ? { channel } : {}) })
    if (error) return { error: error.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/faq`)
    return { success: "FAQ saved" }
}

/** One step of the FAQ conversation on the worker, using the unsaved form config. */
export async function previewFaq(
    config: FaqConfig,
    session: FaqSession | null,
    input: FaqInput,
    testNumber?: string
): Promise<FaqPreviewResult | { error: string }> {
    await requireUser()
    try {
        return await callWorker<FaqPreviewResult>("/automations/faq/preview", {
            method: "POST",
            body: JSON.stringify({ config, session, input, test_number: testNumber || undefined }),
        })
    } catch (e) {
        return { error: e instanceof Error ? e.message : "Preview failed" }
    }
}

export type UnansweredQuestion = { question: string; count: number; lastAskedAt: string }

/** What people asked that the FAQ menu couldn't match, grouped by exact wording — already
 *  logged by every "no_match" event, just never surfaced before. */
export async function getUnansweredFaqQuestions(limit = 10): Promise<UnansweredQuestion[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("auto_reply_log")
        .select("trigger_text, created_at")
        .eq("platform", "whatsapp")
        .eq("reply_type", "faq")
        .eq("reply_text", "no_match")
        .order("created_at", { ascending: false })
        .limit(300)
    const byQuestion = new Map<string, { count: number; lastAskedAt: string }>()
    for (const row of data ?? []) {
        const q = row.trigger_text?.trim()
        if (!q) continue
        const key = q.toLowerCase()
        const existing = byQuestion.get(key)
        if (existing) existing.count++
        else byQuestion.set(key, { count: 1, lastAskedAt: row.created_at })
    }
    return [...byQuestion.entries()]
        .map(([key, v]) => ({ question: key, ...v }))
        .sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt))
        .slice(0, limit)
}

// ─── shared ───────────────────────────────────────────────────────────────────

async function readAutomation(key: string): Promise<{ enabled: boolean; channel: AutomationChannel; config: unknown }> {
    const { data } = await adminClient().from("automations").select("enabled, channel, config").eq("key", key).maybeSingle()
    return { enabled: !!data?.enabled, channel: channelOf(data?.channel), config: data?.config ?? {} }
}

async function writeAutomation(key: string, config: unknown, enabled: boolean, label: string, channel?: AutomationChannel): Promise<{ success?: string; error?: string }> {
    const problem = await channelProblem(key, enabled, channel)
    if (problem) return { error: problem }
    const { error } = await adminClient().from("automations").upsert({ key, platform: "whatsapp", enabled, config, ...(channel ? { channel } : {}) })
    if (error) return { error: error.message }
    revalidatePath(PAGE)
    revalidatePath(`${PAGE}/${key}`)
    return { success: `${label} saved` }
}

const workerAction = async <T>(path: string, init?: RequestInit): Promise<T | { error: string }> => {
    try {
        return await callWorker<T>(path, init)
    } catch (e) {
        return { error: e instanceof Error ? e.message : "Worker request failed" }
    }
}

// ─── Invite Tracker ───────────────────────────────────────────────────────────

export async function getInviteTracker(): Promise<{ enabled: boolean; config: InviteTrackerConfig }> {
    await requireUser()
    const row = await readAutomation("invite_tracker")
    return { enabled: row.enabled, config: withInviteDefaults(row.config) }
}

export async function saveInviteTracker(config: InviteTrackerConfig, enabled: boolean) {
    await requireUser()
    const c = withInviteDefaults(config)
    const lb = c.leaderboard_command.trim().toLowerCase()
    const mine = c.my_invites_command.trim().toLowerCase()
    if (!lb || !mine) return { error: "Both commands are required" }
    if (lb === mine) return { error: "Leaderboard and my-invites commands must be different" }
    return writeAutomation("invite_tracker", {
        ...c,
        leaderboard_command: lb,
        my_invites_command: mine,
        top_n: Math.min(50, Math.max(1, Math.round(Number(c.top_n) || 10))),
        milestones: {
            ...c.milestones,
            counts: Array.from(new Set(c.milestones.counts.map(Number).filter(n => n > 0).map(Math.round))).sort((a, b) => a - b),
        },
    }, enabled, "Invite Tracker")
}

export async function previewInviteMessages(config: InviteTrackerConfig) {
    await requireUser()
    return workerAction<InvitePreview>("/automations/invite-tracker/preview", { method: "POST", body: JSON.stringify({ config }) })
}

export async function getInviteLeaderboards() {
    await requireUser()
    return workerAction<{ groups: GroupLeaderboard[] }>("/automations/invite-tracker/leaderboard")
}

export async function resetInviteGroup(groupId: string) {
    await requireUser()
    return workerAction<{ success: boolean }>("/automations/invite-tracker/reset", { method: "POST", body: JSON.stringify({ group_id: groupId }) })
}

// ─── Scheduled actions ────────────────────────────────────────────────────────

export async function getScheduledActions(): Promise<{ enabled: boolean; config: ScheduledActionsConfig }> {
    await requireUser()
    const row = await readAutomation("scheduled_actions")
    return { enabled: row.enabled, config: withScheduledDefaults(row.config) }
}

function validateScheduled(c: ScheduledActionsConfig): string | null {
    if (c.items.length > MAX_ITEMS) return `Max ${MAX_ITEMS} scheduled messages`
    for (const [i, it] of c.items.entries()) {
        const name = it.name.trim() || `Message ${i + 1}`
        if (!it.message.trim()) return `"${name}": message is empty`
        const recipients = it.numbers.length + it.groups.length
        if (!recipients) return `"${name}": add at least one number or group`
        if (recipients > MAX_RECIPIENTS) return `"${name}": max ${MAX_RECIPIENTS} recipients`
        if (!/^\d{1,2}:\d{2}$/.test(it.schedule.time)) return `"${name}": pick a time`
        if (it.schedule.repeat === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(it.schedule.date)) return `"${name}": pick a date`
        if (it.schedule.repeat === "weekly" && !it.schedule.days.length) return `"${name}": pick at least one weekday`
    }
    return null
}

export async function saveScheduledActions(config: ScheduledActionsConfig, enabled: boolean) {
    await requireUser()
    const c = withScheduledDefaults(config)
    const problem = validateScheduled(c)
    if (problem) return { error: problem }
    return writeAutomation("scheduled_actions", {
        ...c,
        gap_seconds: Math.min(120, Math.max(1, Math.round(Number(c.gap_seconds) || 5))),
        items: c.items.map(it => ({ ...it, name: it.name.trim(), numbers: cleanList(it.numbers) })),
    }, enabled, "Scheduled actions")
}

export async function previewScheduledActions(config: ScheduledActionsConfig) {
    await requireUser()
    return workerAction<ScheduledPreview>("/automations/scheduled-actions/preview", { method: "POST", body: JSON.stringify({ config }) })
}

/** Really sends the item on WhatsApp right now (uses the unsaved form version of it). */
export async function sendScheduledNow(config: ScheduledActionsConfig, itemId: string) {
    await requireUser()
    return workerAction<SendNowResult>("/automations/scheduled-actions/send-now", {
        method: "POST",
        body: JSON.stringify({ config, item_id: itemId }),
    })
}

// ─── WhatsApp groups (for pickers) ────────────────────────────────────────────

export async function listWhatsAppGroups(): Promise<{ groups: Array<{ id: string; name: string }> } | { error: string }> {
    await requireUser()
    return workerAction<{ groups: Array<{ id: string; name: string }> }>("/groups")
}

// ─── Giveaway ─────────────────────────────────────────────────────────────────

export async function getGiveaways(): Promise<{ enabled: boolean; config: GiveawayConfig }> {
    await requireUser()
    const row = await readAutomation("giveaway")
    return { enabled: row.enabled, config: withGiveawayDefaults(row.config) }
}

export async function saveGiveaways(config: GiveawayConfig, enabled: boolean) {
    await requireUser()
    const c = withGiveawayDefaults(config)
    if (c.items.length > MAX_GIVEAWAYS) return { error: `Max ${MAX_GIVEAWAYS} giveaways` }
    for (const [i, g] of c.items.entries()) {
        const name = g.name.trim() || `Giveaway ${i + 1}`
        if (!g.prize.trim()) return { error: `"${name}": add the prize` }
        if (!g.groups.length) return { error: `"${name}": pick at least one group` }
        if (!g.keyword.trim()) return { error: `"${name}": add an entry keyword` }
        if (!g.start_at || !g.end_at || g.end_at <= g.start_at) return { error: `"${name}": end time must be after start time` }
        if (g.winners_count < 1 || g.winners_count > MAX_WINNERS) return { error: `"${name}": winners must be 1–${MAX_WINNERS}` }
    }
    return writeAutomation("giveaway", {
        ...c,
        items: c.items.map(g => ({ ...g, name: g.name.trim(), prize: g.prize.trim(), keyword: g.keyword.trim().toLowerCase() })),
    }, enabled, "Giveaways")
}

export async function previewGiveaways(config: GiveawayConfig) {
    await requireUser()
    return workerAction<{ items: GiveawayPreview[] }>("/automations/giveaway/preview", { method: "POST", body: JSON.stringify({ config }) })
}

/** Draws winners right now and announces them on WhatsApp. */
export async function endGiveawayNow(config: GiveawayConfig, id: string) {
    await requireUser()
    return workerAction<{ winners?: Array<{ id: string }> }>("/automations/giveaway/end-now", { method: "POST", body: JSON.stringify({ config, id }) })
}

export async function rerollGiveaway(config: GiveawayConfig, id: string) {
    await requireUser()
    return workerAction<{ id: string; name?: string }>("/automations/giveaway/reroll", { method: "POST", body: JSON.stringify({ config, id }) })
}

// ─── Quiz, Poll & Daily Challenge ─────────────────────────────────────────────

export async function getEngagement(): Promise<{ enabled: boolean; channel: AutomationChannel; config: EngagementConfig }> {
    await requireUser()
    const row = await readAutomation("quiz_poll_challenge")
    return { enabled: row.enabled, channel: row.channel, config: withEngagementDefaults(row.config) }
}

function validateEngagement(c: EngagementConfig, channel: AutomationChannel): string | null {
    if (c.items.length > MAX_ACTIVITIES) return `Max ${MAX_ACTIVITIES} activities`
    for (const [i, a] of c.items.entries()) {
        const name = a.name.trim() || `Activity ${i + 1}`
        // on Meta there are no groups: posts go to every contact in the 24h window
        if (channel === "web" && !a.groups.length) return `"${name}": pick at least one group`
        if (!/^\d{1,2}:\d{2}$/.test(a.schedule.time)) return `"${name}": pick a time`
        if (a.schedule.repeat === "once" && !/^\d{4}-\d{2}-\d{2}$/.test(a.schedule.date)) return `"${name}": pick a date`
        if (a.schedule.repeat === "weekly" && !a.schedule.days.length) return `"${name}": pick at least one weekday`
        if (a.type === "daily_challenge" && !a.challenges.some(x => x.trim())) return `"${name}": add at least one challenge`
        if (a.type === "quiz") {
            if (!a.questions.length) return `"${name}": add at least one question`
            for (const [qi, q] of a.questions.entries()) {
                const opts = q.options.filter(o => o.trim())
                if (!q.question.trim()) return `"${name}" question ${qi + 1} is empty`
                if (opts.length < 2) return `"${name}" question ${qi + 1}: add at least 2 options`
                if (!q.options[q.correct]?.trim()) return `"${name}" question ${qi + 1}: mark the correct option`
            }
        }
        if (a.type === "poll") {
            if (!a.question.trim()) return `"${name}": add the poll question`
            const opts = a.options.filter(o => o.trim())
            if (opts.length < 2 || opts.length > MAX_OPTIONS) return `"${name}": a poll needs 2–${MAX_OPTIONS} options`
            if (new Set(opts.map(o => o.trim().toLowerCase())).size !== opts.length) return `"${name}": poll options must be different`
        }
    }
    return null
}

export async function saveEngagement(config: EngagementConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withEngagementDefaults(config)
    const problem = validateEngagement(c, channel ?? (await readAutomation("quiz_poll_challenge")).channel)
    if (problem) return { error: problem }
    // drop empty options; keep the quiz "correct" index pointing at the same option
    const items = c.items.map(a => {
        if (a.type === "poll") return { ...a, options: a.options.map(o => o.trim()).filter(Boolean) }
        if (a.type === "quiz") {
            return {
                ...a,
                questions: a.questions.map(q => {
                    const kept = q.options.map((o, i) => ({ o: o.trim(), i })).filter(x => x.o)
                    return { ...q, options: kept.map(x => x.o), correct: Math.max(0, kept.findIndex(x => x.i === q.correct)) }
                }),
            }
        }
        return { ...a, challenges: a.challenges.map(x => x.trim()).filter(Boolean), done_keywords: cleanList(a.done_keywords) }
    })
    return writeAutomation("quiz_poll_challenge", { ...c, items }, enabled, "Activities", channel)
}

export async function previewEngagement(config: EngagementConfig, channel?: AutomationChannel) {
    await requireUser()
    return workerAction<EngagementPreview>("/automations/engagement/preview", { method: "POST", body: JSON.stringify({ config, channel }) })
}

/** Posts the activity right now: in its groups (web) or to every recent contact (Meta). Real messages. */
export async function postActivityNow(config: EngagementConfig, id: string, channel?: AutomationChannel) {
    await requireUser()
    return workerAction<{ posted: number }>("/automations/engagement/post-now", { method: "POST", body: JSON.stringify({ config, id, channel }) })
}

// ─── Hate speech & violence prevention ────────────────────────────────────────

export async function getModeration(): Promise<{ enabled: boolean; config: ModerationConfig }> {
    await requireUser()
    const row = await readAutomation("hate_speech_prevention")
    return { enabled: row.enabled, config: withModerationDefaults(row.config) }
}

export async function saveModeration(config: ModerationConfig, enabled: boolean) {
    await requireUser()
    const c = withModerationDefaults(config)
    const words = Array.from(new Set(c.words.map(w => w.trim().toLowerCase()).filter(Boolean)))
    if (words.length > MAX_WORDS) return { error: `Max ${MAX_WORDS} blocked words` }
    if (enabled && !words.length && !c.ai.enabled) return { error: "Add at least one blocked word (or turn on AI detection) before enabling" }
    if (c.ai.enabled && !c.ai.categories.length) return { error: "Pick at least one AI category" }
    if (c.notify_admin.enabled && c.notify_admin.number.replace(/\D/g, "").length < 8) return { error: "Enter a valid admin WhatsApp number" }
    return writeAutomation("hate_speech_prevention", {
        ...c,
        words,
        strikes: {
            ...c.strikes,
            limit: Math.min(50, Math.max(1, Math.round(Number(c.strikes.limit) || 3))),
            window_hours: Math.min(2160, Math.max(1, Math.round(Number(c.strikes.window_hours) || 24))),
        },
    }, enabled, "Moderation")
}

/** Checks a sample message against the unsaved config on the worker. Nothing is deleted. */
export async function testModeration(config: ModerationConfig, text: string) {
    await requireUser()
    return workerAction<ModerationTestResult>("/automations/moderation/test", { method: "POST", body: JSON.stringify({ config, text }) })
}

export async function getModerationStatus(config: ModerationConfig) {
    await requireUser()
    return workerAction<ModerationStatus>("/automations/moderation/status", { method: "POST", body: JSON.stringify({ config }) })
}

// ─── Automod in groups ────────────────────────────────────────────────────────

export async function getAutomod(): Promise<{ enabled: boolean; config: AutomodConfig }> {
    await requireUser()
    const row = await readAutomation("automod")
    return { enabled: row.enabled, config: withAutomodDefaults(row.config) }
}

const clampInt = (v: unknown, d: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || d)))

export async function saveAutomod(config: AutomodConfig, enabled: boolean) {
    await requireUser()
    const c = withAutomodDefaults(config)
    const r = c.rules
    const anyOn = Object.entries(r).some(([k, v]) => v.enabled && (k !== "media" || r.media.types.length > 0))
    if (enabled && !anyOn) return { error: "Turn on at least one rule before enabling" }
    if (r.media.enabled && !r.media.types.length) return { error: "Pick at least one media type to block (or turn that rule off)" }
    if (c.whitelist.length > MAX_LIST || r.links.allow.length > MAX_LIST) return { error: `Max ${MAX_LIST} entries per list` }
    if (c.notify_admin.enabled && c.notify_admin.number.replace(/\D/g, "").length < 8) return { error: "Enter a valid admin WhatsApp number" }
    const domain = (s: string) => s.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").replace(/[/?#].*$/, "")
    return writeAutomation("automod", {
        ...c,
        whitelist: cleanList(c.whitelist).map(p => p.replace(/\D/g, "")).filter(p => p.length >= 8),
        rules: {
            ...r,
            links: { ...r.links, allow: Array.from(new Set(cleanList(r.links.allow).map(domain).filter(Boolean))) },
            mentions: { ...r.mentions, max: clampInt(r.mentions.max, 5, 1, 256) },
            long_message: { ...r.long_message, max_chars: clampInt(r.long_message.max_chars, 1500, 50, 65000) },
            caps: { ...r.caps, percent: clampInt(r.caps.percent, 70, 30, 100) },
            emoji: { ...r.emoji, max: clampInt(r.emoji.max, 15, 1, 500) },
            duplicate: { ...r.duplicate, limit: clampInt(r.duplicate.limit, 2, 1, 20), minutes: clampInt(r.duplicate.minutes, 10, 1, 1440) },
            flood: { ...r.flood, max_messages: clampInt(r.flood.max_messages, 5, 2, 100), seconds: clampInt(r.flood.seconds, 10, 3, 600) },
        },
        strikes: {
            ...c.strikes,
            limit: clampInt(c.strikes.limit, 3, 1, 50),
            window_hours: clampInt(c.strikes.window_hours, 24, 1, 2160),
        },
    }, enabled, "Automod")
}

/** Checks a sample message against the unsaved config on the worker. Nothing is deleted. */
export async function testAutomod(config: AutomodConfig, input: AutomodTestInput) {
    await requireUser()
    return workerAction<AutomodTestResult>("/automations/automod/test", { method: "POST", body: JSON.stringify({ config, ...input }) })
}

export async function getAutomodStatus(config: AutomodConfig) {
    await requireUser()
    return workerAction<AutomodStatus>("/automations/automod/status", { method: "POST", body: JSON.stringify({ config }) })
}

// ─── Command based ────────────────────────────────────────────────────────────

export async function getCommands(): Promise<{ enabled: boolean; channel: AutomationChannel; config: CommandsConfig }> {
    await requireUser()
    const row = await readAutomation("command_based")
    return { enabled: row.enabled, channel: row.channel, config: withCommandsDefaults(row.config) }
}

function validateCommands(c: CommandsConfig): string | null {
    if (c.commands.length > MAX_COMMANDS) return `Max ${MAX_COMMANDS} commands`
    if (!c.prefix.trim()) return "Command prefix can't be empty"
    const names = new Set<string>()
    for (const [i, cmd] of c.commands.entries()) {
        const name = slug(cmd.name)
        const label = name ? `${c.prefix}${name}` : `Command ${i + 1}`
        if (!name) return `${label}: give it a name (letters, numbers, - or _)`
        if (RESERVED.includes(name) || name === slug(c.cancel_word)) return `${label} is built in — pick another name`
        if (names.has(name)) return `${label} is used twice`
        names.add(name)
        if (cmd.action === "reply" && !cmd.reply_text.trim() && !cmd.media_url.trim()) return `${label}: add a reply`
        if (cmd.media_url && !/^https?:\/\//i.test(cmd.media_url)) return `${label}: media link must start with http(s)://`
        if (cmd.action === "flow") {
            if (!cmd.steps.length) return `${label}: add at least one step`
            if (cmd.steps.length > MAX_STEPS) return `${label}: max ${MAX_STEPS} steps`
            const ids = new Set(cmd.steps.map(s => s.id))
            for (const [si, st] of cmd.steps.entries()) {
                const where = `${label} step ${si + 1}`
                if (st.type === "question") {
                    if (!st.text.trim()) return `${where}: write the question`
                    if (!slug(st.var)) return `${where}: give the answer a name`
                    if (st.input === "options" && st.options.filter(o => o.trim()).length < 2) return `${where}: add at least 2 options`
                }
                if (st.type === "condition") {
                    if (!slug(st.cond_var)) return `${where}: pick which answer to check`
                    for (const t of [st.then_go, st.else_go]) if (t !== "next" && t !== "end" && !ids.has(t)) return `${where}: points to a step that no longer exists`
                }
                if (st.type === "action") {
                    if (st.notify.enabled && st.notify.number.replace(/\D/g, "").length < 8) return `${where}: enter a valid WhatsApp number for the alert`
                    if (st.webhook.enabled && !/^https?:\/\//i.test(st.webhook.url)) return `${where}: webhook URL must start with http(s)://`
                }
            }
        }
    }
    return null
}

export async function saveCommands(config: CommandsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withCommandsDefaults(config)
    const problem = validateCommands(c)
    if (problem) return { error: problem }
    return writeAutomation("command_based", {
        ...c,
        admin_numbers: cleanList(c.admin_numbers),
        commands: c.commands.map(cmd => ({
            ...cmd,
            name: slug(cmd.name),
            aliases: cleanList(cmd.aliases).map(a => a.toLowerCase()),
            steps: cmd.steps.map(st => ({ ...st, var: slug(st.var), cond_var: slug(st.cond_var), options: st.options.map(o => o.trim()).filter(Boolean) })),
        })),
    }, enabled, "Commands", channel)
}

/** One chat step on the worker with the unsaved config. Nothing is sent, saved or posted. */
export async function previewCommands(config: CommandsConfig, session: CommandSession | null, text: string, opts: { asAdmin: boolean; inGroup: boolean }) {
    await requireUser()
    return workerAction<CommandPreview>("/automations/commands/preview", {
        method: "POST",
        body: JSON.stringify({ config, session, text, as_admin: opts.asAdmin, in_group: opts.inGroup }),
    })
}

export async function getSubmissions() {
    await requireUser()
    return workerAction<{ submissions: Submission[] }>("/automations/commands/submissions")
}

// ─── Lead capture ─────────────────────────────────────────────────────────────

export async function getLeadCaptureAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: LeadCaptureConfig }> {
    await requireUser()
    const row = await readAutomation("lead_capture")
    return { enabled: row.enabled, channel: row.channel, config: withLeadCaptureDefaults(row.config) }
}

export async function saveLeadCaptureAutomation(config: LeadCaptureConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withLeadCaptureDefaults(config)
    if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { error: "Add at least one trigger keyword, or switch to \"every message\"" }
    if (c.followup.enabled && !c.followup.message.trim()) return { error: "Add a follow-up message, or turn follow-up off" }
    return writeAutomation("lead_capture", {
        ...c,
        trigger_keywords: cleanList(c.trigger_keywords),
        excluded_numbers: cleanList(c.excluded_numbers),
        followup: { ...c.followup, after_hours: Math.min(720, Math.max(1, Math.round(Number(c.followup.after_hours) || 24))) },
    }, enabled, "Lead capture", channel)
}

/** Captured leads, newest first. Read directly — this is data, not automation logic. */
export async function getLeads(limit = 50): Promise<WaLead[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_leads")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as WaLead[]
}

export async function setLeadStatus(id: string, status: WaLead["status"]): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const { error } = await adminClient().from("wa_leads").update({ status }).eq("id", id)
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/lead_capture`)
    return { success: "Updated" }
}

// ─── Sentiment & intent tagging ─────────────────────────────────────────────────

export async function getConversationTagsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: ConversationTagsConfig }> {
    await requireUser()
    const row = await readAutomation("conversation_tags")
    return { enabled: row.enabled, channel: row.channel, config: withConversationTagsDefaults(row.config) }
}

export async function saveConversationTagsAutomation(config: ConversationTagsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withConversationTagsDefaults(config)
    return writeAutomation("conversation_tags", { ...c, excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Sentiment & intent tagging", channel)
}

/** Tagged conversations, newest first. Read directly — this is data, not automation logic. */
export async function getConversationTags(limit = 50): Promise<ConversationTag[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_conversation_tags")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as ConversationTag[]
}

// ─── Business hours ──────────────────────────────────────────────────────────────

export async function getBusinessHoursAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: BusinessHoursConfig }> {
    await requireUser()
    const row = await readAutomation("business_hours")
    return { enabled: row.enabled, channel: row.channel, config: withBusinessHoursDefaults(row.config) }
}

export async function saveBusinessHoursAutomation(config: BusinessHoursConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withBusinessHoursDefaults(config)
    if (!c.away_message.trim()) return { error: "Add an away message" }
    return writeAutomation("business_hours", { ...c, excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Business hours", channel)
}

// ─── Booking requests ────────────────────────────────────────────────────────────

export async function getBookingRequestsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: BookingRequestsConfig }> {
    await requireUser()
    const row = await readAutomation("booking_requests")
    return { enabled: row.enabled, channel: row.channel, config: withBookingRequestsDefaults(row.config) }
}

export async function saveBookingRequestsAutomation(config: BookingRequestsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withBookingRequestsDefaults(config)
    if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { error: "Add at least one trigger keyword, or switch to \"every message\"" }
    if (!c.ask_date_message.trim() || !c.ask_time_message.trim() || !c.confirmation_message.trim()) return { error: "All three messages are required" }
    return writeAutomation("booking_requests", { ...c, trigger_keywords: cleanList(c.trigger_keywords), excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Booking requests", channel)
}

/** Captured booking requests, newest first. Read directly — this is data, not automation logic. */
export async function getBookingRequests(limit = 50): Promise<WaBookingRequest[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_booking_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as WaBookingRequest[]
}

export async function setBookingRequestStatus(id: string, status: WaBookingRequest["status"]): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const { error } = await adminClient().from("wa_booking_requests").update({ status }).eq("id", id)
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/booking_requests`)
    return { success: "Updated" }
}

// ─── Support tickets ─────────────────────────────────────────────────────────────

export async function getSupportTicketsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: SupportTicketsConfig }> {
    await requireUser()
    const row = await readAutomation("support_tickets")
    return { enabled: row.enabled, channel: row.channel, config: withSupportTicketsDefaults(row.config) }
}

export async function saveSupportTicketsAutomation(config: SupportTicketsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withSupportTicketsDefaults(config)
    if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { error: "Add at least one trigger keyword, or switch to \"every message\"" }
    if (!c.ask_details_message.trim() || !c.confirmation_message.trim()) return { error: "Both messages are required" }
    return writeAutomation("support_tickets", { ...c, trigger_keywords: cleanList(c.trigger_keywords), excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Support tickets", channel)
}

/** Open tickets, newest first. Read directly — this is data, not automation logic. */
export async function getSupportTickets(limit = 50): Promise<WaSupportTicket[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_support_tickets")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as WaSupportTicket[]
}

export async function setSupportTicketStatus(id: string, status: WaSupportTicket["status"]): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const { error } = await adminClient().from("wa_support_tickets").update({ status }).eq("id", id)
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/support_tickets`)
    return { success: "Updated" }
}

// ─── Feedback requests ───────────────────────────────────────────────────────────

export async function getFeedbackRequestsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: FeedbackRequestsConfig }> {
    await requireUser()
    const row = await readAutomation("feedback_requests")
    return { enabled: row.enabled, channel: row.channel, config: withFeedbackRequestsDefaults(row.config) }
}

export async function saveFeedbackRequestsAutomation(config: FeedbackRequestsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withFeedbackRequestsDefaults(config)
    if (!c.question_message.trim() || !c.thank_you_message.trim()) return { error: "Both messages are required" }
    return writeAutomation("feedback_requests", {
        ...c,
        excluded_numbers: cleanList(c.excluded_numbers),
        after_hours: Math.min(168, Math.max(0, Math.round(Number(c.after_hours) || 1))),
    }, enabled, "Feedback requests", channel)
}

/** Feedback responses, newest first. Read directly — this is data, not automation logic. */
export async function getFeedbackRequests(limit = 50): Promise<WaFeedbackRequest[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_feedback_requests")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as WaFeedbackRequest[]
}

// ─── Group welcome ───────────────────────────────────────────────────────────────

export async function getGroupWelcome(): Promise<{ enabled: boolean; config: GroupWelcomeConfig }> {
    await requireUser()
    const row = await readAutomation("group_welcome")
    return { enabled: row.enabled, config: withGroupWelcomeDefaults(row.config) }
}

export async function saveGroupWelcome(config: GroupWelcomeConfig, enabled: boolean) {
    await requireUser()
    const c = withGroupWelcomeDefaults(config)
    if (!c.welcome_message.trim()) return { error: "Add a welcome message" }
    return writeAutomation("group_welcome", { ...c, excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Group welcome")
}

// ─── Drip campaigns ───────────────────────────────────────────────────────────────

export async function getDripCampaignsAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: DripCampaignsConfig }> {
    await requireUser()
    const row = await readAutomation("drip_campaigns")
    return { enabled: row.enabled, channel: row.channel, config: withDripCampaignsDefaults(row.config) }
}

export async function saveDripCampaignsAutomation(config: DripCampaignsConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withDripCampaignsDefaults(config)
    if (c.steps.length === 0) return { error: "Add at least one step to the sequence" }
    if (c.steps.some(s => !s.message.trim())) return { error: "Every step needs a message" }
    if (c.trigger === "keywords" && cleanList(c.trigger_keywords).length === 0) return { error: "Add at least one trigger keyword, or switch to \"every message\"" }
    return writeAutomation("drip_campaigns", {
        ...c,
        trigger_keywords: cleanList(c.trigger_keywords),
        excluded_numbers: cleanList(c.excluded_numbers),
        steps: c.steps.map(s => ({ ...s, delay_hours: Math.max(0, Math.round(Number(s.delay_hours) || 0)) })),
    }, enabled, "Drip campaigns", channel)
}

/** Active/completed enrollments, most recently enrolled first. Read directly — this is data, not automation logic. */
export async function getDripEnrollments(limit = 50): Promise<WaDripEnrollment[]> {
    await requireUser()
    const { data } = await adminClient()
        .from("wa_drip_enrollments")
        .select("*")
        .order("enrolled_at", { ascending: false })
        .limit(limit)
    return (data ?? []) as WaDripEnrollment[]
}

export async function stopDripEnrollment(id: string): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const { error } = await adminClient().from("wa_drip_enrollments").update({ status: "stopped" }).eq("id", id)
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/drip_campaigns`)
    return { success: "Stopped" }
}

// ─── AI builder (conditional flows) ──────────────────────────────────────────────

export type BuilderStep = { id: string; message: string; options: Array<{ match: string[]; next_step: string | null }>; fallback_step: string | null }
export type BuilderProposal = { name: string; trigger_keywords: string[]; steps: BuilderStep[]; summary: string }
export type BuilderUsage = { input_tokens: number; output_tokens: number; cost_usd: number }

/** Asks the worker's AI builder for a flow (or an edit of `current`). Nothing is saved. */
export async function askFlowBuilder(prompt: string, current?: Omit<BuilderProposal, "summary">): Promise<{ proposal: BuilderProposal; usage: BuilderUsage } | { error: string }> {
    await requireUser()
    const res = await workerAction<{ proposal: BuilderProposal; usage: BuilderUsage }>("/automations/ai-builder/generate", {
        method: "POST",
        body: JSON.stringify({ prompt, current }),
    })
    return res
}

/** Saves an accepted proposal as a new WhatsApp flow. */
export async function createFlowFromProposal(p: BuilderProposal): Promise<{ success?: string; error?: string; id?: string }> {
    await requireUser()
    const { data, error } = await adminClient()
        .from("conditional_flows")
        .insert({ platform: "whatsapp", name: p.name, description: p.summary, trigger_keywords: p.trigger_keywords, steps: p.steps, is_active: true })
        .select("id")
        .single()
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/conditions_based`)
    return { success: `Created "${p.name}"`, id: data.id }
}

/** Replaces an existing flow's name, triggers and steps with an accepted proposal. */
export async function applyProposalToFlow(flowId: string, p: BuilderProposal): Promise<{ success?: string; error?: string }> {
    await requireUser()
    const { error } = await adminClient()
        .from("conditional_flows")
        .update({ name: p.name, description: p.summary, trigger_keywords: p.trigger_keywords, steps: p.steps, updated_at: new Date().toISOString() })
        .eq("id", flowId)
    if (error) return { error: error.message }
    revalidatePath(`${PAGE}/conditions_based`)
    return { success: `Updated "${p.name}"` }
}

// ─── Auto translation ─────────────────────────────────────────────────────────────

export async function getAutoTranslationAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: AutoTranslationConfig }> {
    await requireUser()
    const row = await readAutomation("auto_translation")
    return { enabled: row.enabled, channel: row.channel, config: withAutoTranslationDefaults(row.config) }
}

export async function saveAutoTranslationAutomation(config: AutoTranslationConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withAutoTranslationDefaults(config)
    if (!c.target_language.trim()) return { error: "Set a target language" }
    return writeAutomation("auto_translation", { ...c, excluded_numbers: cleanList(c.excluded_numbers) }, enabled, "Auto translation", channel)
}

// ─── Re-engagement ────────────────────────────────────────────────────────────────

export async function getReEngagementAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: ReEngagementConfig }> {
    await requireUser()
    const row = await readAutomation("re_engagement")
    return { enabled: row.enabled, channel: row.channel, config: withReEngagementDefaults(row.config) }
}

export async function saveReEngagementAutomation(config: ReEngagementConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withReEngagementDefaults(config)
    if (!c.message.trim()) return { error: "Add a check-in message" }
    return writeAutomation("re_engagement", {
        ...c,
        excluded_numbers: cleanList(c.excluded_numbers),
        inactive_after_days: Math.min(365, Math.max(1, Math.round(Number(c.inactive_after_days) || 14))),
        cooldown_days: Math.min(730, Math.max(1, Math.round(Number(c.cooldown_days) || 90))),
    }, enabled, "Re-engagement", channel)
}

// ─── Weekly digest ────────────────────────────────────────────────────────────────

export async function getWeeklyDigestAutomation(): Promise<{ enabled: boolean; channel: AutomationChannel; config: WeeklyDigestConfig }> {
    await requireUser()
    const row = await readAutomation("weekly_digest")
    return { enabled: row.enabled, channel: row.channel, config: withWeeklyDigestDefaults(row.config) }
}

export async function saveWeeklyDigestAutomation(config: WeeklyDigestConfig, enabled: boolean, channel?: AutomationChannel) {
    await requireUser()
    const c = withWeeklyDigestDefaults(config)
    if (!c.recipient.replace(/\D/g, "")) return { error: "Add a recipient WhatsApp number" }
    if (!Object.values(c.sections).some(Boolean)) return { error: "Include at least one section" }
    if (c.schedule.repeat === "weekly" && c.schedule.days.length === 0) return { error: "Pick at least one day" }
    return writeAutomation("weekly_digest", c, enabled, "Weekly digest", channel)
}
