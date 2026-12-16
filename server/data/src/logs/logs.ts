import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

// Logs and stats: campaign sending log, automation replies, AI calls and cost, send limits, MCP audit.
// Shared by the dashboard logs pages, /v1/logs/* and the analytics_* MCP tools. Read only.

type Row = Record<string, unknown>;

export interface PageOptions {
    /** 1-based */
    page?: number;
    /** rows per page, 1-200 (default 50) */
    page_size?: number;
}

export type Page<T = Row> = { rows: T[]; total: number; page: number; page_size: number };

const pageRange = (opts: PageOptions): { from: number; to: number; page: number; size: number } | string => {
    const page = opts.page ?? 1;
    const size = opts.page_size ?? 50;
    if (!Number.isInteger(page) || page < 1) return "page must be 1 or more";
    if (!Number.isInteger(size) || size < 1 || size > 200) return "page_size must be 1-200";
    return { from: (page - 1) * size, to: page * size - 1, page, size };
};

// ─── campaign sending log ────────────────────────────────────────────────────────────────────────────────────────

export interface SendingLogOptions extends PageOptions {
    campaign_id?: string;
    /** pending, sent, delivered, read, failed */
    status?: string;
}

/** One row per campaign message, newest first, with the campaign name and the contact. */
export const listSendingLog = async (opts: SendingLogOptions = {}): Promise<ServiceResult<Page>> => {
    const r = pageRange(opts);
    if (typeof r === "string") return errResult("invalid_input", r);
    const db = getDb();
    let q = db
        .from("whatsapp_sending_log")
        .select("id, status, sent_at, delivered_at, read_at, error_message, message_id, created_at, campaign_id, contact_id", { count: "exact" });
    if (opts.campaign_id) q = q.eq("campaign_id", opts.campaign_id);
    if (opts.status) q = q.eq("status", opts.status);
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(r.from, r.to);
    if (error) return errResult("internal", error.message);
    const rows = (data ?? []) as Row[];
    const ids = (k: "campaign_id" | "contact_id") => [...new Set(rows.map((x) => x[k]).filter(Boolean))] as string[];
    const [campaigns, contacts] = await Promise.all([
        ids("campaign_id").length ? db.from("whatsapp_campaigns").select("id, name").in("id", ids("campaign_id")) : Promise.resolve({ data: [] as Row[] }),
        ids("contact_id").length ? db.from("whatsapp_audience_contacts").select("id, phone_number, name").in("id", ids("contact_id")) : Promise.resolve({ data: [] as Row[] }),
    ]);
    const byId = (list: Row[] | null) => new Map((list ?? []).map((x) => [x.id, x]));
    const c1 = byId(campaigns.data as Row[] | null);
    const c2 = byId(contacts.data as Row[] | null);
    return okResult({
        rows: rows.map((x) => ({ ...x, campaign: c1.get(x.campaign_id) ?? null, contact: c2.get(x.contact_id) ?? null })),
        total: count ?? 0,
        page: r.page,
        page_size: r.size,
    });
};

// ─── automation replies ──────────────────────────────────────────────────────────────────────────────────────────

export interface AutoRepliesOptions extends PageOptions {
    /** reply_type: ai, conditional_flow, fallback, opt_out_ack, handover, faq, scheduled, moderation, automod, command, translation, re_engagement, digest */
    type?: string;
    /** the contact or group id the reply went to */
    contact?: string;
}

/** Automatic replies (AI, FAQ, commands, flows...), newest first. Also the "recent replies" widget. */
export const listAutoReplies = async (opts: AutoRepliesOptions = {}): Promise<ServiceResult<Page>> => {
    const r = pageRange(opts);
    if (typeof r === "string") return errResult("invalid_input", r);
    let q = getDb().from("auto_reply_log").select("*", { count: "exact" }).eq("platform", "whatsapp");
    if (opts.type) q = q.eq("reply_type", opts.type);
    if (opts.contact) q = q.eq("contact_identifier", opts.contact);
    const { data, error, count } = await q.order("sent_at", { ascending: false }).range(r.from, r.to);
    if (error) return errResult("internal", error.message);
    return okResult({ rows: (data ?? []) as Row[], total: count ?? 0, page: r.page, page_size: r.size });
};

// ─── AI calls ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface AiInteractionsOptions extends PageOptions {
    feature?: string;
    status?: "success" | "error";
    contact?: string;
    /** include the prompts, messages and raw answer (large); default false */
    full?: boolean;
}

const AI_SHORT_COLS =
    "id, platform, feature, contact_identifier, model, status, user_input, response_text, error_message, latency_ms, input_tokens, output_tokens, cost_usd, created_at";

/** Every AI request the app made, newest first. */
export const listAiInteractions = async (opts: AiInteractionsOptions = {}): Promise<ServiceResult<Page>> => {
    const r = pageRange(opts);
    if (typeof r === "string") return errResult("invalid_input", r);
    if (opts.status && opts.status !== "success" && opts.status !== "error") return errResult("invalid_input", "status must be success or error");
    let q = getDb().from("ai_interaction_log").select(opts.full ? "*" : AI_SHORT_COLS, { count: "exact" }).eq("platform", "whatsapp");
    if (opts.feature) q = q.eq("feature", opts.feature);
    if (opts.status) q = q.eq("status", opts.status);
    if (opts.contact) q = q.eq("contact_identifier", opts.contact);
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(r.from, r.to);
    if (error) return errResult("internal", error.message);
    return okResult({ rows: (data ?? []) as Row[], total: count ?? 0, page: r.page, page_size: r.size });
};

export type AiCostBucket = { cost: number; inputTokens: number; outputTokens: number; calls: number; unpriced: number };
export type AiCostSummary = {
    totals: { today: AiCostBucket; last7: AiCostBucket; last30: AiCostBucket; all: AiCostBucket };
    byFeature: Array<AiCostBucket & { feature: string }>;
    byContact: Array<AiCostBucket & { contact: string; platform: string }>;
    byDay: Array<{ day: string; cost: number; calls: number }>;
    /** calls made before cost tracking existed, or on a model with no known rate */
    unpriced: number;
    truncated: boolean;
};

const emptyBucket = (): AiCostBucket => ({ cost: 0, inputTokens: 0, outputTokens: 0, calls: 0, unpriced: 0 });
const addTo = (b: AiCostBucket, x: { cost_usd: number | null; input_tokens: number | null; output_tokens: number | null }) => {
    b.cost += Number(x.cost_usd ?? 0);
    b.inputTokens += x.input_tokens ?? 0;
    b.outputTokens += x.output_tokens ?? 0;
    b.calls += 1;
    if (x.cost_usd == null) b.unpriced += 1;
};

/** AI cost totals (today, 7 and 30 days, all), by feature, top contacts and the last 14 days, from the newest 20,000 calls. */
export const getAiCosts = async (): Promise<ServiceResult<AiCostSummary>> => {
    const LIMIT = 20000;
    const { data, error } = await getDb()
        .from("ai_interaction_log")
        .select("feature, contact_identifier, platform, cost_usd, input_tokens, output_tokens, created_at")
        .order("created_at", { ascending: false })
        .limit(LIMIT);
    if (error) return errResult("internal", error.message);

    type AiRow = { feature: string | null; contact_identifier: string | null; platform: string; cost_usd: number | null; input_tokens: number | null; output_tokens: number | null; created_at: string };
    const rows = (data ?? []) as AiRow[];
    const now = Date.now();
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const totals = { today: emptyBucket(), last7: emptyBucket(), last30: emptyBucket(), all: emptyBucket() };
    const byFeature = new Map<string, AiCostBucket>();
    const byContact = new Map<string, AiCostBucket & { platform: string }>();
    const byDay = new Map<string, { cost: number; calls: number }>();
    let unpriced = 0;

    for (const x of rows) {
        const at = new Date(x.created_at).getTime();
        if (x.cost_usd == null) unpriced += 1;
        addTo(totals.all, x);
        if (now - at <= 30 * 86_400_000) addTo(totals.last30, x);
        if (now - at <= 7 * 86_400_000) addTo(totals.last7, x);
        if (at >= startOfToday.getTime()) addTo(totals.today, x);

        const feature = x.feature ?? "ai_reply (before tracking)";
        const f = byFeature.get(feature) ?? emptyBucket();
        addTo(f, x);
        byFeature.set(feature, f);

        // contact-less rows (builder, moderation, previews) are filed under their feature, not as a contact
        if (x.contact_identifier && x.contact_identifier !== x.feature) {
            const c = byContact.get(x.contact_identifier) ?? { ...emptyBucket(), platform: x.platform };
            addTo(c, x);
            byContact.set(x.contact_identifier, c);
        }

        if (now - at <= 14 * 86_400_000) {
            const day = new Date(x.created_at).toISOString().slice(0, 10);
            const d = byDay.get(day) ?? { cost: 0, calls: 0 };
            d.cost += Number(x.cost_usd ?? 0);
            d.calls += 1;
            byDay.set(day, d);
        }
    }

    // always 14 slots, oldest first
    const days: Array<{ day: string; cost: number; calls: number }> = [];
    for (let i = 13; i >= 0; i--) {
        const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10);
        days.push({ day, ...(byDay.get(day) ?? { cost: 0, calls: 0 }) });
    }

    return okResult({
        totals,
        byFeature: [...byFeature.entries()].map(([feature, b]) => ({ feature, ...b })).sort((a, b) => b.cost - a.cost),
        byContact: [...byContact.entries()].map(([contact, b]) => ({ contact, ...b })).sort((a, b) => b.cost - a.cost).slice(0, 15),
        byDay: days,
        unpriced,
        truncated: rows.length >= LIMIT,
    });
};

// ─── send limits ─────────────────────────────────────────────────────────────────────────────────────────────────

export type SendLimit = { sent_in_window: number; limit: number; time_frame_minutes: number; is_limit_exceeded: boolean };

const limitFrom = async (view: "inbox_updates_stats" | "updates_stats"): Promise<ServiceResult<SendLimit>> => {
    const { data, error } = await getDb().from(view).select("updates_count, message_count, time_frame_minutes, is_limit_exceeded").limit(1);
    if (error) return errResult("internal", error.message);
    const x = (data?.[0] ?? null) as Row | null;
    if (!x) return errResult("not_found", "No send-limit settings saved yet");
    return okResult({
        sent_in_window: Number(x.updates_count ?? 0),
        limit: Number(x.message_count ?? 0),
        time_frame_minutes: Number(x.time_frame_minutes ?? 0),
        is_limit_exceeded: Boolean(x.is_limit_exceeded),
    });
};

/** API and automation messages sent in the current window against their limit. */
export const getApiSendLimit = () => limitFrom("inbox_updates_stats");
/** Campaign messages sent in the current window against their limit. */
export const getCampaignSendLimit = () => limitFrom("updates_stats");

/** Both send limits. */
export const getSendLimits = async (): Promise<ServiceResult<{ api: SendLimit; campaign: SendLimit }>> => {
    const [api, campaign] = await Promise.all([getApiSendLimit(), getCampaignSendLimit()]);
    if (api.error !== undefined) return api;
    if (campaign.error !== undefined) return campaign;
    return okResult({ api: api.data, campaign: campaign.data });
};

// ─── MCP audit ───────────────────────────────────────────────────────────────────────────────────────────────────

export interface McpCallsOptions extends PageOptions {
    server?: string;
    tool?: string;
    status?: "success" | "error";
    caller_kind?: string;
    client_id?: string;
}

/** MCP tool calls, newest first: who (caller kind, OAuth client), which tool, outcome, timing, argument names and sizes. */
export const listMcpCalls = async (opts: McpCallsOptions = {}): Promise<ServiceResult<Page>> => {
    const r = pageRange(opts);
    if (typeof r === "string") return errResult("invalid_input", r);
    if (opts.status && opts.status !== "success" && opts.status !== "error") return errResult("invalid_input", "status must be success or error");
    let q = getDb()
        .from("mcp_tool_log")
        .select("id, server, tool, status, arg_keys, arg_sizes, caller_kind, client_id, error_message, latency_ms, created_at", { count: "exact" });
    if (opts.server) q = q.eq("server", opts.server);
    if (opts.tool) q = q.eq("tool", opts.tool);
    if (opts.status) q = q.eq("status", opts.status);
    if (opts.caller_kind) q = q.eq("caller_kind", opts.caller_kind);
    if (opts.client_id) q = q.eq("client_id", opts.client_id);
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(r.from, r.to);
    if (error) return errResult("internal", error.message);
    return okResult({ rows: (data ?? []) as Row[], total: count ?? 0, page: r.page, page_size: r.size });
};
