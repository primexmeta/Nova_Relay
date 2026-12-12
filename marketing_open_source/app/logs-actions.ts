"use server";

import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { workspaceAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache";

// Lazy, not module-level: Next's build collects page data for every route (even
// force-dynamic ones) by importing this module, and a clean release build has no
// SUPABASE_SERVICE_ROLE_KEY at all (only the self-hoster's runtime does) -- supabase-js
// throws on a missing key before any query runs, so eager client creation crashes the build.
const createSupabaseAdminClient = (): SupabaseClient => workspaceAdmin()

// ─── WhatsApp Sending Log ──────────────────────────────────────────────────

export async function getWhatsAppSendingLog(page = 1, pageSize = 50) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
 
    const { data, error, count } = await supabase
        .from("whatsapp_sending_log")
        .select(
            `id, status, sent_at, delivered_at, read_at, error_message, message_id, created_at,
             campaign:campaign_id(id, name),
             contact:contact_id(id, phone_number, name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);
 
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── WhatsApp Automation Log ───────────────────────────────────────────────

export async function getWhatsAppAutomationLog(page = 1, pageSize = 50) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("auto_reply_log")
        .select("*", { count: "exact" })
        .eq("platform", "whatsapp")
        .order("sent_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── Email Sending Log ─────────────────────────────────────────────────────

export async function getEmailSendingLog(page = 1, pageSize = 50) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("email_sending_log")
        .select(
            `id, status, sent_at, error_message, created_at,
             campaign:campaign_id(id, subject),
             contact:contact_id(id, email, company_name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── Email Automation Log ──────────────────────────────────────────────────

export async function getEmailAutomationLog(page = 1, pageSize = 50) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("auto_reply_log")
        .select("*", { count: "exact" })
        .eq("platform", "email")
        .order("sent_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── SMS Sending Log ───────────────────────────────────────────────────────

export async function getSmsSendingLog(page = 1, pageSize = 50) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
 
    const { data, error, count } = await supabase
        .from("sms_sending_log")
        .select(
            `id, status, sent_at, delivered_at, error_message, message_sid, created_at,
             campaign:campaign_id(id, name),
             contact:contact_id(id, phone_number, company_name)`,
            { count: "exact" }
        )
        .order("created_at", { ascending: false })
        .range(from, to);
 
    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

// ─── AI Interaction Log ────────────────────────────────────────────────────

export async function getAiInteractionLog(
    platform: "whatsapp" | "email",
    page = 1,
    pageSize = 50
) {
    const supabase = createSupabaseAdminClient();
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await supabase
        .from("ai_interaction_log")
        .select("*", { count: "exact" })
        .eq("platform", platform)
        .order("created_at", { ascending: false })
        .range(from, to);

    if (error) throw new Error(error.message);
    return { rows: data ?? [], total: count ?? 0 };
}

export type AiCostSummary = {
    totals: { today: AiCostBucket; last7: AiCostBucket; last30: AiCostBucket; all: AiCostBucket }
    byFeature: Array<AiCostBucket & { feature: string }>
    byContact: Array<AiCostBucket & { contact: string; platform: string }>
    byDay: Array<{ day: string; cost: number; calls: number }>
    /** calls made before cost tracking existed, or on a model with no known rate */
    unpriced: number
    truncated: boolean
}
export type AiCostBucket = { cost: number; inputTokens: number; outputTokens: number; calls: number; unpriced: number }

const emptyBucket = (): AiCostBucket => ({ cost: 0, inputTokens: 0, outputTokens: 0, calls: 0, unpriced: 0 })
const addTo = (b: AiCostBucket, r: { cost_usd: number | null; input_tokens: number | null; output_tokens: number | null }) => {
    b.cost += Number(r.cost_usd ?? 0)
    b.inputTokens += r.input_tokens ?? 0
    b.outputTokens += r.output_tokens ?? 0
    b.calls += 1
    if (r.cost_usd == null) b.unpriced += 1
}

/** Everything the AI Logs cost panel shows, aggregated from ai_interaction_log (newest 20,000 calls). */
export async function getAiCostSummary(): Promise<AiCostSummary> {
    const LIMIT = 20000
    const supabase = createSupabaseAdminClient()
    const { data, error } = await supabase
        .from("ai_interaction_log")
        .select("feature, contact_identifier, platform, cost_usd, input_tokens, output_tokens, created_at")
        .order("created_at", { ascending: false })
        .limit(LIMIT)
    if (error) throw new Error(error.message)

    const rows = data ?? []
    const now = Date.now()
    const startOfToday = new Date(); startOfToday.setHours(0, 0, 0, 0)
    const totals = { today: emptyBucket(), last7: emptyBucket(), last30: emptyBucket(), all: emptyBucket() }
    const byFeature = new Map<string, AiCostBucket>()
    const byContact = new Map<string, AiCostBucket & { platform: string }>()
    const byDay = new Map<string, { cost: number; calls: number }>()
    let unpriced = 0

    for (const r of rows) {
        const at = new Date(r.created_at).getTime()
        if (r.cost_usd == null) unpriced += 1
        addTo(totals.all, r)
        if (now - at <= 30 * 86_400_000) addTo(totals.last30, r)
        if (now - at <= 7 * 86_400_000) addTo(totals.last7, r)
        if (at >= startOfToday.getTime()) addTo(totals.today, r)

        const feature = r.feature ?? "ai_reply (before tracking)"
        const f = byFeature.get(feature) ?? emptyBucket()
        addTo(f, r); byFeature.set(feature, f)

        // contact-less rows (builder, moderation, previews) are filed under their feature, not as a "contact"
        if (r.contact_identifier && r.contact_identifier !== r.feature) {
            const c = byContact.get(r.contact_identifier) ?? { ...emptyBucket(), platform: r.platform }
            addTo(c, r); byContact.set(r.contact_identifier, c)
        }

        if (now - at <= 14 * 86_400_000) {
            const day = new Date(r.created_at).toISOString().slice(0, 10)
            const d = byDay.get(day) ?? { cost: 0, calls: 0 }
            d.cost += Number(r.cost_usd ?? 0); d.calls += 1; byDay.set(day, d)
        }
    }


    // always 14 slots, oldest first, so the chart is a real timeline even when most days are empty
    const days: Array<{ day: string; cost: number; calls: number }> = []
    for (let i = 13; i >= 0; i--) {
        const day = new Date(now - i * 86_400_000).toISOString().slice(0, 10)
        days.push({ day, ...(byDay.get(day) ?? { cost: 0, calls: 0 }) })
    }

    return {
        totals,
        byFeature: [...byFeature.entries()].map(([feature, b]) => ({ feature, ...b })).sort((a, b) => b.cost - a.cost),
        byContact: [...byContact.entries()].map(([contact, b]) => ({ contact, ...b })).sort((a, b) => b.cost - a.cost).slice(0, 15),
        byDay: days,
        unpriced,
        truncated: rows.length >= LIMIT,
    }
}
