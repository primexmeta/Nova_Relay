"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"
import { requireUser } from "@/lib/require-user"
import { canManageConnections } from "@/lib/instagram/auth"
import { listConnectionContent } from "@/lib/instagram/connections"
import { flowSchema, type TriggerType } from "@/lib/instagram/flow"
import { adminClient } from "@/lib/instagram/server"
import { automationTemplateSchema, buildAutomation, type AutomationTemplateInput } from "@/lib/instagram/templates"
import type { ContentItem } from "@/lib/instagram/types"

// Server actions for the Instagram section. Every one checks the caller itself: they are public
// HTTP endpoints and use the service-role client.

export type InstagramConnection = {
  id: string
  external_account_id: string
  username: string | null
  display_name: string | null
  avatar_url: string | null
  status: "active" | "expired" | "revoked" | "error"
  token_expires_at: string | null
  created_at: string
}

export type InstagramAutomation = {
  id: string
  connection_id: string
  name: string
  status: "draft" | "active" | "paused"
  trigger_type: TriggerType
  trigger_config: Record<string, unknown>
  template: string | null
  template_values: unknown
  created_at: string
  updated_at: string
}

export type InstagramRun = {
  id: string
  status: "running" | "waiting" | "completed" | "failed" | "skipped"
  error: string | null
  started_at: string
  completed_at: string | null
  context: { eventType?: string; triggerText?: string; skippedReason?: string }
  automation: { id: string; name: string } | null
  contact: { username: string | null; display_name: string | null; external_user_id: string } | null
  steps: { id: number; step_id: string; step_type: string; status: string; output: Record<string, unknown> | null; error: string | null; created_at: string }[]
}

export type InstagramStats = {
  connections: number
  activeAutomations: number
  runs: number
  completed: number
  failed: number
  contacts: number
}

const CONNECTION_FIELDS = "id, external_account_id, username, display_name, avatar_url, status, token_expires_at, created_at"

export async function getInstagramConnections(): Promise<InstagramConnection[]> {
  await requireUser()
  const { data, error } = await adminClient()
    .from("instagram_connections")
    .select(CONNECTION_FIELDS)
    .order("created_at", { ascending: true })
  if (error) {
    console.error("Error fetching Instagram connections:", error)
    return []
  }
  return data as InstagramConnection[]
}

export async function canManageInstagramConnections(): Promise<boolean> {
  return canManageConnections(await requireUser())
}

/**
 * Disconnect without throwing away what was built on it: the token is destroyed, the row and its
 * automations stay, so reconnecting the same account brings everything back.
 */
export async function disconnectInstagramConnection(connectionId: string): Promise<{ error?: string }> {
  const user = await requireUser()
  if (!canManageConnections(user)) return { error: "Only admins can disconnect Instagram accounts." }
  const id = z.uuid().parse(connectionId)
  const db = adminClient()

  const { error: credentialsError } = await db.from("instagram_connection_credentials").delete().eq("connection_id", id)
  if (credentialsError) return { error: credentialsError.message }
  const { error } = await db.from("instagram_connections").update({ status: "revoked" }).eq("id", id)
  if (error) return { error: error.message }

  revalidatePath("/instagram", "layout")
  return {}
}

/** Recent posts and reels for the post picker. Empty when the account can't be reached. */
export async function getInstagramContent(connectionId: string): Promise<ContentItem[]> {
  await requireUser()
  return listConnectionContent(z.uuid().parse(connectionId))
}

export async function getInstagramAutomations(): Promise<(InstagramAutomation & { runs: number })[]> {
  await requireUser()
  const db = adminClient()
  const { data, error } = await db
    .from("instagram_automations")
    .select("id, connection_id, name, status, trigger_type, trigger_config, template, template_values, created_at, updated_at")
    .order("created_at", { ascending: false })
  if (error) {
    console.error("Error fetching Instagram automations:", error)
    return []
  }

  const counts = await Promise.all(
    data.map(async (a) => {
      const { count } = await db
        .from("instagram_automation_runs")
        .select("id", { count: "exact", head: true })
        .eq("automation_id", a.id)
      return count ?? 0
    }),
  )
  return data.map((a, i) => ({ ...(a as InstagramAutomation), runs: counts[i] }))
}

export async function getInstagramAutomation(id: string): Promise<InstagramAutomation | null> {
  await requireUser()
  const parsed = z.uuid().safeParse(id)
  if (!parsed.success) return null
  const { data } = await adminClient()
    .from("instagram_automations")
    .select("id, connection_id, name, status, trigger_type, trigger_config, template, template_values, created_at, updated_at")
    .eq("id", parsed.data)
    .maybeSingle()
  return (data as InstagramAutomation | null) ?? null
}

const saveSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Give the automation a name").max(120),
  connectionId: z.uuid("Choose an Instagram account"),
  activate: z.boolean(),
})

export async function saveInstagramAutomation(input: {
  id?: string
  name: string
  connectionId: string
  activate: boolean
  template: AutomationTemplateInput
}): Promise<{ id?: string; error?: string }> {
  const user = await requireUser()

  const meta = saveSchema.safeParse(input)
  if (!meta.success) return { error: meta.error.issues[0]?.message ?? "Invalid automation" }

  const template = automationTemplateSchema.safeParse(input.template)
  if (!template.success) return { error: template.error.issues[0]?.message ?? "Check the automation's fields" }

  const built = buildAutomation(template.data)
  const flow = flowSchema.safeParse(built.flow)
  if (!flow.success) return { error: flow.error.issues[0]?.message ?? "The automation's steps don't fit together" }

  const db = adminClient()
  const { data: connection } = await db
    .from("instagram_connections")
    .select("id")
    .eq("id", meta.data.connectionId)
    .maybeSingle()
  if (!connection) return { error: "That Instagram account isn't connected" }

  const row = {
    connection_id: meta.data.connectionId,
    name: meta.data.name,
    status: meta.data.activate ? "active" : "draft",
    trigger_type: built.triggerType,
    trigger_config: built.triggerConfig,
    flow: flow.data,
    template: template.data.template,
    template_values: input.template.values,
  }

  const { data, error } = meta.data.id
    ? await db.from("instagram_automations").update(row).eq("id", meta.data.id).select("id").single()
    : await db
        .from("instagram_automations")
        .insert({ ...row, created_by: user.id })
        .select("id")
        .single()
  if (error) return { error: error.message }

  revalidatePath("/instagram", "layout")
  return { id: data.id }
}

export async function setInstagramAutomationStatus(id: string, status: "active" | "paused"): Promise<{ error?: string }> {
  await requireUser()
  const { error } = await adminClient()
    .from("instagram_automations")
    .update({ status })
    .eq("id", z.uuid().parse(id))
  if (error) return { error: error.message }
  revalidatePath("/instagram", "layout")
  return {}
}

export async function deleteInstagramAutomation(id: string): Promise<{ error?: string }> {
  await requireUser()
  const { error } = await adminClient().from("instagram_automations").delete().eq("id", z.uuid().parse(id))
  if (error) return { error: error.message }
  revalidatePath("/instagram", "layout")
  return {}
}

export async function getInstagramRuns(options: { automationId?: string; limit?: number } = {}): Promise<InstagramRun[]> {
  await requireUser()
  let query = adminClient()
    .from("instagram_automation_runs")
    .select(
      "id, status, error, started_at, completed_at, context, automation:instagram_automations(id, name), contact:instagram_contacts(username, display_name, external_user_id), steps:instagram_automation_run_steps(id, step_id, step_type, status, output, error, created_at)",
    )
    .order("started_at", { ascending: false })
    .limit(options.limit ?? 50)
  if (options.automationId) query = query.eq("automation_id", z.uuid().parse(options.automationId))

  const { data, error } = await query
  if (error) {
    console.error("Error fetching Instagram runs:", error)
    return []
  }
  return (data as unknown as InstagramRun[]).map((run) => ({
    ...run,
    steps: [...(run.steps ?? [])].sort((a, b) => a.id - b.id),
  }))
}

export async function getInstagramStats(): Promise<InstagramStats> {
  await requireUser()
  const db = adminClient()
  const count = async (table: string, apply?: (q: any) => any) => {
    let q = db.from(table).select("*", { count: "exact", head: true })
    if (apply) q = apply(q)
    const { count } = await q
    return count ?? 0
  }
  const [connections, activeAutomations, runs, completed, failed, contacts] = await Promise.all([
    count("instagram_connections", (q) => q.eq("status", "active")),
    count("instagram_automations", (q) => q.eq("status", "active")),
    count("instagram_automation_runs"),
    count("instagram_automation_runs", (q) => q.eq("status", "completed")),
    count("instagram_automation_runs", (q) => q.eq("status", "failed")),
    count("instagram_contacts"),
  ])
  return { connections, activeAutomations, runs, completed, failed, contacts }
}
