"use server";

import { requireOwner } from "@/lib/require-user"
import { listSendingLog, listSentMessages, listQueuedSends, listAutoReplies, listAiInteractions, getAiCosts, type AiCostSummary as Summary } from "@/server/data/src/logs/logs"

// The logs pages read through the same service functions as /v1/logs and the analytics MCP tools.

export type { AiCostBucket } from "@/server/data/src/logs/logs"
export type AiCostSummary = Summary

const unwrap = <T,>(r: { data?: T; error?: string; message?: string }): T => {
    if (r.error !== undefined || r.data === undefined) throw new Error(r.message ?? "Could not read the log")
    return r.data
}

// ─── Every message sent, and the API queue ─────────────────────────────────

export async function getWhatsAppSentMessages(page = 1, pageSize = 50) {
    await requireOwner()
    const { rows, total } = unwrap(await listSentMessages({ page, page_size: pageSize }))
    return { rows, total }
}

export async function getWhatsAppQueue(page = 1, pageSize = 50) {
    await requireOwner()
    const { rows, total } = unwrap(await listQueuedSends({ page, page_size: pageSize }))
    return { rows, total }
}

// ─── WhatsApp Sending Log ──────────────────────────────────────────────────

export async function getWhatsAppSendingLog(page = 1, pageSize = 50) {
    await requireOwner()
    const { rows, total } = unwrap(await listSendingLog({ page, page_size: pageSize }))
    return { rows, total }
}

// ─── WhatsApp Automation Log ───────────────────────────────────────────────

export async function getWhatsAppAutomationLog(page = 1, pageSize = 50) {
    await requireOwner()
    const { rows, total } = unwrap(await listAutoReplies({ page, page_size: pageSize }))
    return { rows, total }
}

// ─── AI Interaction Log ────────────────────────────────────────────────────

export async function getAiInteractionLog(
    _platform: "whatsapp",
    page = 1,
    pageSize = 50
) {
    await requireOwner()
    const { rows, total } = unwrap(await listAiInteractions({ page, page_size: pageSize, full: true }))
    return { rows, total }
}

/** Everything the AI Logs cost panel shows, aggregated from ai_interaction_log (newest 20,000 calls). */
export async function getAiCostSummary(): Promise<AiCostSummary> {
    await requireOwner()
    return unwrap(await getAiCosts())
}
