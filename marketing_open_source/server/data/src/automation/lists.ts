// The lists the automations fill: leads, booking requests, support tickets, feedback, conversation tags,
// drip enrollments and unanswered FAQ questions. Shared by the dashboard, the /v1 routes and MCP tools.

import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import type { WaLead } from "../../../../lib/automations/lead-capture";
import type { WaBookingRequest } from "../../../../lib/automations/booking-requests";
import type { WaSupportTicket } from "../../../../lib/automations/support-tickets";
import type { WaFeedbackRequest } from "../../../../lib/automations/feedback-requests";
import type { ConversationTag } from "../../../../lib/automations/conversation-tags";
import type { WaDripEnrollment } from "../../../../lib/automations/drip-campaigns";

export const LEAD_STATUSES = ["new", "qualified", "contacted", "won", "lost"] as const;
export const BOOKING_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export const TICKET_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
export const FEEDBACK_STATUSES = ["pending", "responded", "skipped"] as const;
export const DRIP_STATUSES = ["active", "completed", "stopped"] as const;
export const SENTIMENTS = ["positive", "neutral", "negative"] as const;
export const INTENTS = ["sales", "support", "complaint", "other"] as const;

export type ListOptions = { limit?: number; status?: string };

const MAX_LIMIT = 500;

const checkLimit = (limit: number | undefined, fallback = 50): number | string => {
    const n = limit ?? fallback;
    if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) return `limit must be a whole number from 1 to ${MAX_LIMIT}`;
    return n;
};

const listFrom = async <T>(
    table: string,
    orderBy: string,
    opts: ListOptions,
    statuses: readonly string[] | null,
    extra?: { column: string; value?: string; allowed: readonly string[] }
): Promise<ServiceResult<T[]>> => {
    const limit = checkLimit(opts.limit);
    if (typeof limit === "string") return errResult("invalid_input", limit);
    if (opts.status !== undefined && (!statuses || !statuses.includes(opts.status))) {
        return errResult("invalid_input", statuses ? `status must be one of: ${statuses.join(", ")}` : "This list has no status filter");
    }
    if (extra?.value !== undefined && !extra.allowed.includes(extra.value)) {
        return errResult("invalid_input", `${extra.column} must be one of: ${extra.allowed.join(", ")}`);
    }
    let q = getDb().from(table).select("*");
    if (opts.status !== undefined) q = q.eq("status", opts.status);
    if (extra?.value !== undefined) q = q.eq(extra.column, extra.value);
    const { data, error } = await q.order(orderBy, { ascending: false }).limit(limit);
    if (error) return errResult("internal", error.message);
    return okResult((data ?? []) as T[]);
};

const setStatus = async (table: string, what: string, id: string, status: string, allowed: readonly string[]): Promise<ServiceResult<{ id: string; status: string }>> => {
    if (!allowed.includes(status)) return errResult("invalid_input", `status must be one of: ${allowed.join(", ")}`);
    const { data, error } = await getDb().from(table).update({ status }).eq("id", id).select("id");
    if (error) return errResult("internal", error.message);
    if (!(data ?? []).length) return errResult("not_found", `No ${what} with id ${id}`);
    return okResult({ id, status });
};

// ─── Leads ────────────────────────────────────────────────────────────────────

/** Captured leads, most recently updated first. */
export const listLeads = (opts: ListOptions = {}) => listFrom<WaLead>("wa_leads", "updated_at", opts, LEAD_STATUSES);
export const setLeadStatus = (id: string, status: string) => setStatus("wa_leads", "lead", id, status, LEAD_STATUSES);

// ─── Booking requests ─────────────────────────────────────────────────────────

export const listBookingRequests = (opts: ListOptions = {}) => listFrom<WaBookingRequest>("wa_booking_requests", "created_at", opts, BOOKING_STATUSES);
export const setBookingRequestStatus = (id: string, status: string) => setStatus("wa_booking_requests", "booking request", id, status, BOOKING_STATUSES);

// ─── Support tickets ──────────────────────────────────────────────────────────

export const listSupportTickets = (opts: ListOptions = {}) => listFrom<WaSupportTicket>("wa_support_tickets", "created_at", opts, TICKET_STATUSES);
export const setSupportTicketStatus = (id: string, status: string) => setStatus("wa_support_tickets", "support ticket", id, status, TICKET_STATUSES);

// ─── Feedback ─────────────────────────────────────────────────────────────────

export const listFeedbackRequests = (opts: ListOptions = {}) => listFrom<WaFeedbackRequest>("wa_feedback_requests", "created_at", opts, FEEDBACK_STATUSES);

// ─── Conversation tags ────────────────────────────────────────────────────────

/** Tagged chats, most recently updated first. Filter by sentiment or intent. */
export const listConversationTags = async (opts: { limit?: number; sentiment?: string; intent?: string } = {}): Promise<ServiceResult<ConversationTag[]>> => {
    if (opts.intent !== undefined && !(INTENTS as readonly string[]).includes(opts.intent)) {
        return errResult("invalid_input", `intent must be one of: ${INTENTS.join(", ")}`);
    }
    const first = await listFrom<ConversationTag>("wa_conversation_tags", "updated_at", { limit: opts.intent ? MAX_LIMIT : opts.limit }, null, {
        column: "sentiment", value: opts.sentiment, allowed: SENTIMENTS,
    });
    if (first.error !== undefined || !opts.intent) return first;
    const limit = checkLimit(opts.limit);
    if (typeof limit === "string") return errResult("invalid_input", limit);
    return okResult(first.data.filter((t) => t.intent === opts.intent).slice(0, limit));
};

// ─── Drip enrollments ─────────────────────────────────────────────────────────

/** Enrollments, most recently enrolled first. */
export const listDripEnrollments = (opts: ListOptions = {}) => listFrom<WaDripEnrollment>("wa_drip_enrollments", "enrolled_at", opts, DRIP_STATUSES);

export const stopDripEnrollment = async (id: string): Promise<ServiceResult<{ id: string; status: "stopped" }>> => {
    const { data, error } = await getDb().from("wa_drip_enrollments").update({ status: "stopped" }).eq("id", id).select("id");
    if (error) return errResult("internal", error.message);
    if (!(data ?? []).length) return errResult("not_found", `No drip enrollment with id ${id}`);
    return okResult({ id, status: "stopped" });
};

// ─── Unanswered FAQ questions ─────────────────────────────────────────────────

export type UnansweredQuestion = { question: string; count: number; lastAskedAt: string };

/**
 * What people asked that the FAQ menu could not match, grouped by wording (lower-cased),
 * from the last 300 "no_match" events. Most asked first.
 */
export const listUnansweredFaqQuestions = async (limit = 10): Promise<ServiceResult<UnansweredQuestion[]>> => {
    const n = checkLimit(limit, 10);
    if (typeof n === "string") return errResult("invalid_input", n);
    const { data, error } = await getDb()
        .from("auto_reply_log")
        .select("trigger_text, created_at")
        .eq("platform", "whatsapp")
        .eq("reply_type", "faq")
        .eq("reply_text", "no_match")
        .order("created_at", { ascending: false })
        .limit(300);
    if (error) return errResult("internal", error.message);
    const byQuestion = new Map<string, { count: number; lastAskedAt: string }>();
    for (const row of (data ?? []) as Array<{ trigger_text: string | null; created_at: string }>) {
        const q = row.trigger_text?.trim();
        if (!q) continue;
        const key = q.toLowerCase();
        const existing = byQuestion.get(key);
        if (existing) existing.count++;
        else byQuestion.set(key, { count: 1, lastAskedAt: row.created_at });
    }
    return okResult([...byQuestion.entries()]
        .map(([key, v]) => ({ question: key, ...v }))
        .sort((a, b) => b.count - a.count || b.lastAskedAt.localeCompare(a.lastAskedAt))
        .slice(0, n));
};
