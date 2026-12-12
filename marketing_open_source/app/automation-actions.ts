"use server"

import { requireOwner } from "@/lib/require-user"
import { createClient, SupabaseClient } from "@supabase/supabase-js"
import { supabaseAdmin } from "@/lib/supabase/admin"
import { revalidatePath } from "next/cache"

// Service-role client: see lib/supabase/admin.ts
const adminClient = (): SupabaseClient => supabaseAdmin()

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
    formatting_rules: Record<string, any>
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
    const supabase = adminClient()
    const { data } = await supabase
        .from("automation_settings")
        .select("*")
        .eq("platform", platform)
        .single()
    return data
}

export async function saveAutomationSettings(
    platform: AutomationPlatform,
    formData: FormData
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()
    const { error } = await supabase
        .from("automation_settings")
        .update({
            ai_enabled: formData.get("ai_enabled") === "true",
            conditional_enabled: formData.get("conditional_enabled") === "true",
            ai_reply_delay_seconds: Number(formData.get("ai_reply_delay_seconds") ?? 30),
            updated_at: new Date().toISOString(),
        })
        .eq("platform", platform)

    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Settings saved" }
}

// ─── AI Prompt Config ─────────────────────────────────────────────────────────

export async function getAiPromptConfig(platform: AutomationPlatform): Promise<AiPromptConfig | null> {
    await requireOwner()
    const supabase = adminClient()
    const { data } = await supabase
        .from("ai_prompt_config")
        .select("*")
        .eq("platform", platform)
        .single()
    return data
}

export async function saveAiPromptConfig(
    platform: AutomationPlatform,
    formData: FormData
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()

    const allowedRaw = formData.get("allowed_topics") as string
    const restrictedRaw = formData.get("restricted_topics") as string

    const allowed_topics = allowedRaw
        ? allowedRaw.split("\n").map(s => s.trim()).filter(Boolean)
        : []
    const restricted_topics = restrictedRaw
        ? restrictedRaw.split("\n").map(s => s.trim()).filter(Boolean)
        : []

    const { error } = await supabase
        .from("ai_prompt_config")
        .update({
            general_prompt: formData.get("general_prompt") as string,
            allowed_topics,
            restricted_topics,
            fallback_message: formData.get("fallback_message") as string,
            fallback_mode: formData.get("fallback_mode") as "reply" | "silent",
            tone: formData.get("tone") as string,
            response_length: formData.get("response_length") as string,
            updated_at: new Date().toISOString(),
        })
        .eq("platform", platform)

    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Prompt configuration saved" }
}

// ─── Conditional Flows ────────────────────────────────────────────────────────

export async function getConditionalFlows(platform: AutomationPlatform): Promise<ConditionalFlow[]> {
    await requireOwner()
    const supabase = adminClient()
    const { data } = await supabase
        .from("conditional_flows")
        .select("*")
        .eq("platform", platform)
        .order("created_at", { ascending: false })
    return data ?? []
}

export async function createConditionalFlow(
    platform: AutomationPlatform,
    formData: FormData
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()

    const keywordsRaw = formData.get("trigger_keywords") as string
    const trigger_keywords = keywordsRaw
        ? keywordsRaw.split(",").map(s => s.trim()).filter(Boolean)
        : []

    const { error } = await supabase.from("conditional_flows").insert({
        platform,
        name: formData.get("name") as string,
        description: (formData.get("description") as string) || null,
        trigger_keywords,
        steps: [],
        is_active: true,
    })

    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow created" }
}

export async function toggleConditionalFlow(
    id: string,
    platform: AutomationPlatform,
    is_active: boolean
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()
    const { error } = await supabase
        .from("conditional_flows")
        .update({ is_active, updated_at: new Date().toISOString() })
        .eq("id", id)

    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow updated" }
}

export async function deleteConditionalFlow(
    id: string,
    platform: AutomationPlatform
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()
    const { error } = await supabase.from("conditional_flows").delete().eq("id", id)
    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow deleted" }
}

export async function saveFlowSteps(
    id: string,
    platform: AutomationPlatform,
    steps: ConditionalFlowStep[]
): Promise<{ success?: string; error?: string }> {
    await requireOwner()
    const supabase = adminClient()
    const { error } = await supabase
        .from("conditional_flows")
        .update({ steps, updated_at: new Date().toISOString() })
        .eq("id", id)

    if (error) return { error: error.message }
    revalidatePath(`/${platform}/automation`)
    return { success: "Flow steps saved" }
}
