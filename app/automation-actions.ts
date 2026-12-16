"use server"

import { requireOwner } from "@/lib/require-user"
import type { Db } from "@/lib/db"
import { getDb } from "@/lib/db";
import { revalidatePath } from "next/cache"
import { listFlows, createFlow, updateFlow, deleteFlow } from "@/server/data/src/automation/flows"

const adminClient = (): Db => getDb()

// ─── Types ───────────────────────────────────────────────────────────────────

export type AutomationPlatform = "whatsapp"

export type AutomationSettings = {
    id: string
    platform: AutomationPlatform
    ai_enabled: boolean
    conditional_enabled: boolean
    ai_reply_delay_seconds: number
    created_at: string
    updated_at: string
}

export type AiPromptConfig = {
    id: string
    platform: AutomationPlatform
    general_prompt: string
    allowed_topics: string[]
    restricted_topics: string[]
    fallback_message: string
    fallback_mode: "reply" | "silent"
    tone: "friendly" | "professional" | "salesy" | "formal"
    response_length: "short" | "medium" | "detailed"
    formatting_rules: Record<string, unknown>
    created_at: string
    updated_at: string
}

export type ConditionalFlowStep = {
    id: string
    message: string
    options: Array<{ match: string[]; next_step: string | null }>
    fallback_step: string | null
}

export type ConditionalFlow = {
    id: string
    platform: AutomationPlatform
    name: string
    description: string | null
    is_active: boolean
    trigger_keywords: string[]
    steps: ConditionalFlowStep[]
    created_at: string
    updated_at: string
}

// ─── Automation Settings ──────────────────────────────────────────────────────

export async function getAutomationSettings(platform: AutomationPlatform): Promise<AutomationSettings | null> {
    await requireOwner()
    const db = adminClient()
    const { data } = await db
        .from("automation_settings")
        .select("*")
        .eq("platform", platform)
        .single()
    return data
}

// ─── AI Prompt Config ─────────────────────────────────────────────────────────

export async function getAiPromptConfig(platform: AutomationPlatform): Promise<AiPromptConfig | null> {
    await requireOwner()
    const db = adminClient()
    const { data } = await db
        .from("ai_prompt_config")
        .select("*")
        .eq("platform", platform)
        .single()
    return data
}

// ─── Conditional Flows ────────────────────────────────────────────────────────
// Shared with /v1/flows and the automation MCP server (server/data/src/automation/flows.ts).

export async function getConditionalFlows(_platform: AutomationPlatform): Promise<ConditionalFlow[]> {
    await requireOwner()
    const r = await listFlows()
    return r.error === undefined ? (r.data as ConditionalFlow[]) : []
}

export async function createConditionalFlow(
    platform: AutomationPlatform,
    formData: FormData
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const keywordsRaw = formData.get("trigger_keywords") as string
    const trigger_keywords = keywordsRaw
        ? keywordsRaw.split(",").map(s => s.trim()).filter(Boolean)
        : []
    const r = await createFlow({
        name: formData.get("name") as string,
        description: (formData.get("description") as string) || null,
        trigger_keywords,
        steps: [],
        is_active: true,
    })
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow created" }
}

export async function toggleConditionalFlow(
    id: string,
    platform: AutomationPlatform,
    is_active: boolean
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const r = await updateFlow(id, { is_active })
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow updated" }
}

export async function deleteConditionalFlow(
    id: string,
    platform: AutomationPlatform
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const r = await deleteFlow(id)
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow deleted" }
}

export async function saveFlowSteps(
    id: string,
    platform: AutomationPlatform,
    steps: ConditionalFlowStep[]
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const r = await updateFlow(id, { steps })
    if (r.error !== undefined) return { error: r.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow steps saved" }
}
