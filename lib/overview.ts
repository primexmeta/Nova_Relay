// The numbers behind the Overview page (/whatsapp). Server only: every query runs here, sums happen in SQL where the
// tables can be large (messages), and the page gets one plain object.

import { getDb, getDriver } from "./db"
import { listCampaignsWithStats, type CampaignStats } from "../server/data/src/campaigns/campaigns"
import { AUTOMATION_CATALOG } from "./automations/catalog"

/** Messages are counted in half-hour buckets, so the browser can group them by day and hour in its own time zone
 * (whole and half-hour offsets, e.g. India's +5:30, both land on bucket edges). */
export const BUCKET_SECONDS = 1800
export const WINDOW_DAYS = 30

export type MessageBucket = { b: number; dir: "in" | "out"; n: number }

export type WaitingChat = { id: string; name: string; preview: string | null; at: string | null; unread: number }

export type CampaignRow = { id: string; name: string; status: string; createdAt: string; stats: CampaignStats }

export type Overview = {
    generatedAt: string
    /** 60 days of buckets: the last 30 for the charts, the 30 before for the change */
    buckets: MessageBucket[]
    activeChats: { now: number; before: number }
    chats: { total: number; groups: number; unread: number }
    waiting: { count: number; top: WaitingChat[] }
    contacts: { total: number; newThisWeek: number; audiences: number; optedOut: number }
    campaigns: { total: number; running: number; totals: CampaignStats; recent: CampaignRow[] }
    templates: number
    automations: { on: number; total: number; aiReplies: number; autoReplies: number; aiCostUsd: number }
    pipeline: { newLeads: number; leads: number; pendingBookings: number; openTickets: number }
}

const num = (v: unknown) => Number(v ?? 0) || 0
/** a phone column as bare digits, so +91 98765-43210 and 919876543210 count as one person */
const digits = (col: string) => `REPLACE(REPLACE(REPLACE(REPLACE(COALESCE(${col}, ''), '+', ''), ' ', ''), '-', ''), '@c.us', '')`
const daysAgo = (d: number) => new Date(Date.now() - d * 86400_000).toISOString()

const count = async (table: string, where: (q: ReturnType<ReturnType<typeof getDb>["from"]>) => unknown = (q) => q): Promise<number> => {
    const q = getDb().from(table).select("*", { count: "exact", head: true })
    const { count: n } = (await where(q)) as { count: number | null }
    return n ?? 0
}

export const getOverview = async (): Promise<Overview> => {
    const d = await getDriver()
    const since60 = daysAgo(WINDOW_DAYS * 2)
    const since30 = daysAgo(WINDOW_DAYS)
    const bucketExpr = d.dialect === "sqlite"
        ? `CAST(strftime('%s', created_at) AS INTEGER) / ${BUCKET_SECONDS}`
        : `FLOOR(EXTRACT(EPOCH FROM created_at) / ${BUCKET_SECONDS})::bigint`

    const [bucketRows, activeRows, chatRows, contactRows, waitingRows, campaigns] = await Promise.all([
        d.all(`SELECT ${bucketExpr} AS b, direction AS dir, COUNT(*) AS n FROM wa_messages WHERE created_at >= ? AND deleted_at IS NULL GROUP BY 1, 2`, [since60]),
        d.all(
            `SELECT SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS now, SUM(CASE WHEN created_at < ? THEN 1 ELSE 0 END) AS before
             FROM (SELECT conversation_id, MAX(created_at) AS created_at FROM wa_messages WHERE created_at >= ? GROUP BY conversation_id) t`,
            [since30, since30, since60],
        ),
        d.all(`SELECT COUNT(*) AS total, SUM(CASE WHEN is_group THEN 1 ELSE 0 END) AS groups, SUM(COALESCE(unread_count, 0)) AS unread FROM wa_conversations WHERE NOT is_self`),
        // everyone you chat with one to one, saved in Contacts or in an audience, once per number. "New" = first seen this
        // week: for a chat, its first message (chats imported from the phone keep their real dates), else when it was added
        d.all(
            `SELECT COUNT(*) AS total, SUM(CASE WHEN first_at >= ? THEN 1 ELSE 0 END) AS fresh FROM (
               SELECT p, MIN(at) AS first_at FROM (
                 SELECT ${digits("phone_number")} AS p, created_at AS at FROM whatsapp_contacts
                 UNION ALL SELECT ${digits("phone_number")} AS p, created_at AS at FROM whatsapp_audience_contacts
                 UNION ALL SELECT ${digits("c.phone")} AS p,
                   COALESCE((SELECT MIN(m.created_at) FROM wa_messages m WHERE m.conversation_id = c.id), c.created_at) AS at
                   FROM wa_conversations c WHERE NOT c.is_group AND NOT c.is_self AND c.phone IS NOT NULL AND c.phone <> ''
               ) u WHERE p <> '' GROUP BY p) t`,
            [daysAgo(7)],
        ),
        getDb().from("wa_conversations")
            .select("id, name, custom_name, push_name, phone, last_message_text, last_message_at, unread_count", { count: "exact" })
            .eq("last_message_direction", "in").eq("is_group", false).eq("archived", false).eq("is_self", false)
            // only recent ones: a chat that went quiet months ago (old phone history) is not waiting any more
            .gte("last_message_at", since30)
            .order("last_message_at", { ascending: false }).limit(6),
        listCampaignsWithStats(),
    ])

    // a conversation counts as active in the window of its latest message, so "before" is chats that went quiet
    const activeChats = { now: num(activeRows[0]?.now), before: num(activeRows[0]?.before) }

    const campaignList = (campaigns.error === undefined ? campaigns.data : []) as unknown as (CampaignRow & { created_at: string })[]
    const totals: CampaignStats = { total: 0, sent: 0, delivered: 0, read: 0, failed: 0, pending: 0 }
    for (const c of campaignList) for (const k of Object.keys(totals) as (keyof CampaignStats)[]) totals[k] += num(c.stats?.[k])

    const waitingData = (waitingRows.data ?? []) as Record<string, unknown>[]
    const [templates, audiences, optedOut, automationsOn, aiReplies, aiCost, autoReplies, newLeads, leads, pendingBookings, openTickets] = await Promise.all([
        count("whatsapp_templates"),
        count("whatsapp_audiences"),
        count("opted_out_contacts"),
        count("automations", (q) => (q as { eq: (c: string, v: unknown) => unknown }).eq("enabled", true)),
        count("ai_interaction_log", (q) => (q as { gte: (c: string, v: unknown) => { eq: (c: string, v: unknown) => unknown } }).gte("created_at", since30).eq("status", "success")),
        d.all(`SELECT SUM(COALESCE(cost_usd, 0)) AS c FROM ai_interaction_log WHERE created_at >= ?`, [since30]),
        count("auto_reply_log", (q) => (q as { gte: (c: string, v: unknown) => unknown }).gte("created_at", since30)),
        count("wa_leads", (q) => (q as { eq: (c: string, v: unknown) => unknown }).eq("status", "new")),
        count("wa_leads"),
        count("wa_booking_requests", (q) => (q as { eq: (c: string, v: unknown) => unknown }).eq("status", "pending")),
        count("wa_support_tickets", (q) => (q as { in: (c: string, v: unknown[]) => unknown }).in("status", ["open", "in_progress"])),
    ])

    return {
        generatedAt: new Date().toISOString(),
        buckets: bucketRows.map((r) => ({ b: num(r.b), dir: r.dir === "out" ? "out" : "in", n: num(r.n) })),
        activeChats,
        chats: { total: num(chatRows[0]?.total), groups: num(chatRows[0]?.groups), unread: num(chatRows[0]?.unread) },
        waiting: {
            count: waitingRows.count ?? waitingData.length,
            top: waitingData.slice(0, 5).map((r) => ({
                id: String(r.id),
                name: String(r.custom_name || r.name || r.push_name || (r.phone ? `+${r.phone}` : "Unknown")),
                preview: (r.last_message_text as string | null) ?? null,
                at: (r.last_message_at as string | null) ?? null,
                unread: num(r.unread_count),
            })),
        },
        contacts: { total: num(contactRows[0]?.total), newThisWeek: num(contactRows[0]?.fresh), audiences, optedOut },
        campaigns: {
            total: campaignList.length,
            running: campaignList.filter((c) => c.status === "active" || c.status === "scheduled").length,
            totals,
            recent: [...campaignList]
                .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
                .slice(0, 5)
                .map((c) => ({ id: c.id, name: c.name, status: c.status, createdAt: c.created_at, stats: c.stats })),
        },
        templates,
        automations: { on: automationsOn, total: AUTOMATION_CATALOG.filter((a) => a.status === "ready").length, aiReplies, autoReplies, aiCostUsd: num(aiCost[0]?.c) },
        pipeline: { newLeads, leads, pendingBookings, openTickets },
    }
}
