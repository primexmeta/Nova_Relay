import type { SupabaseClient } from "@supabase/supabase-js"
import {
  decodePayload,
  encodePayload,
  flowSchema,
  isTriggerType,
  matchesKeywords,
  triggerConfigSchemas,
  type Flow,
} from "@/lib/instagram/flow"
import { markConnectionUnusable } from "@/lib/instagram/connections"
import { instagramActions } from "@/lib/instagram/provider"
import { adminClient, decrypt } from "@/lib/instagram/server"
import { ProviderError, type InstagramActions, type MessageButton, type NormalizedEvent } from "@/lib/instagram/types"
import { fillVariables, needsName } from "@/lib/instagram/variables"

// The automation engine, ported from ochra-automation and trimmed to what this app runs:
// public comment replies, DMs with buttons / quick replies, and the follow gate. Credits,
// pacing settings, moderation and email steps are left out.
//
// The `instagram_events` table is the queue. A webhook stores each event with a short
// `process_after` delay (so replies read as human), and `processQueue` claims due events,
// runs every matching automation, and either marks them processed or puts them back for a retry.

type Db = SupabaseClient

export const QUEUE = {
  batchSize: 25,
  lockSeconds: 120,
  maxAttempts: 5,
  maxRetryDelaySeconds: 3600,
} as const

export const RUNS = {
  maxStepsPerRun: 50,
  /** One comment matching a dozen automations would multiply every comment by twelve. */
  maxRunsPerEvent: 5,
  /** Instagram can take a few seconds to reflect a follow that happened just before the tap. */
  followRecheckDelayMs: 4000,
} as const

/**
 * The pause before replying. A stranger waits longest, somebody mid-conversation least. Meta's
 * messaging policy wants an answer within 30 seconds, so the ceiling stays well under it.
 */
const PACING = {
  firstContact: { minMs: 5_000, maxMs: 10_000 },
  returning: { minMs: 3_000, maxMs: 6_000 },
  active: { minMs: 1_000, maxMs: 3_000 },
  activeWithinMs: 7 * 24 * 60 * 60 * 1000,
} as const
export const MAX_PLANNED_DELAY_MS = PACING.firstContact.maxMs

function replyDelayMs(known: { last_interaction_at?: string | null } | null): number {
  const last = known?.last_interaction_at ? Date.parse(known.last_interaction_at) : NaN
  const window = !known
    ? PACING.firstContact
    : Number.isFinite(last) && Date.now() - last < PACING.activeWithinMs
      ? PACING.active
      : PACING.returning
  return window.minMs + Math.random() * (window.maxMs - window.minMs)
}

type Contact = {
  id: string
  connection_id: string
  external_user_id: string
  username: string | null
  display_name: string | null
  email: string | null
}

type Run = {
  id: string
  automation_id: string
  contact_id: string | null
  event_id: number | null
  status: string
  current_step_id: string | null
  context: RunContext
}

type RunContext = {
  eventType: string
  commentId?: string
  /** The post the comment is on: one DM per person per post. */
  mediaId?: string
  triggerText?: string
  privateReplySent?: boolean
  skippedReason?: string
}

type Connection = { id: string; username: string | null }

type Execution = {
  db: Db
  connection: Connection
  run: Run
  flow: Flow
  actions: InstagramActions
  contact: Contact
  context: RunContext
}

function profileUrl(username: string) {
  return "https://www.instagram.com/" + encodeURIComponent(username) + "/"
}

/** A call that got no answer at all — the socket dropped, DNS blinked, it timed out. Worth retrying. */
function isTransportError(error: unknown): boolean {
  const parts: string[] = []
  let current: unknown = error
  for (let depth = 0; depth < 4 && current; depth++) {
    const err = current as { message?: string; code?: string; name?: string; cause?: unknown }
    parts.push(err.message ?? "", err.code ?? "", err.name ?? "")
    current = err.cause
  }
  return /fetch failed|network|socket hang up|other side closed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EPIPE|EAI_AGAIN|ENOTFOUND|UND_ERR|terminated|aborted|timeout/i.test(
    parts.join(" "),
  )
}

// ---------------------------------------------------------------------------
// Ingest: called by the webhook before it acknowledges Meta
// ---------------------------------------------------------------------------

export type Ingested = { queued: number; earliestDelayMs: number; latestDelayMs: number }

export async function ingestEvents(events: NormalizedEvent[]): Promise<Ingested> {
  const nothing: Ingested = { queued: 0, earliestDelayMs: 0, latestDelayMs: 0 }
  if (!events.length) return nothing
  const db = adminClient()

  const accountIds = [...new Set(events.map((e) => e.externalAccountId))]
  const { data: connections, error } = await db
    .from("instagram_connections")
    .select("id, external_account_id")
    .in("external_account_id", accountIds)
    .neq("status", "revoked")
  if (error) throw error
  const connectionByAccount = new Map(connections.map((c) => [c.external_account_id as string, c.id as string]))

  const delays: number[] = []
  for (const event of events) {
    const connectionId = connectionByAccount.get(event.externalAccountId)
    if (!connectionId) continue

    const { data: known } = await db
      .from("instagram_contacts")
      .select("last_interaction_at")
      .eq("connection_id", connectionId)
      .eq("external_user_id", event.contact.externalUserId)
      .maybeSingle()

    // A Live comment takes no pause: Meta only accepts a reply while the broadcast is on.
    const delayMs = event.type === "live_comment.created" ? 0 : replyDelayMs(known)

    const { data: row, error: insertError } = await db
      .from("instagram_events")
      .upsert(
        {
          connection_id: connectionId,
          event_type: event.type,
          external_event_id: event.externalEventId,
          payload: JSON.parse(JSON.stringify(event)),
          process_after: new Date(Date.now() + delayMs).toISOString(),
        },
        { onConflict: "external_event_id", ignoreDuplicates: true },
      )
      .select("id")
      .maybeSingle()
    if (insertError) throw insertError
    if (!row) continue // duplicate delivery
    delays.push(delayMs)
  }

  return delays.length
    ? { queued: delays.length, earliestDelayMs: Math.min(...delays), latestDelayMs: Math.max(...delays) }
    : nothing
}

// ---------------------------------------------------------------------------
// Process: drain due events
// ---------------------------------------------------------------------------

type EventRow = {
  id: number
  connection_id: string | null
  payload: NormalizedEvent
  attempts: number
  processed_at: string | null
}

export async function processQueue(batchSize: number = QUEUE.batchSize): Promise<{ processed: number; failed: number }> {
  const db = adminClient()
  const { data, error } = await db.rpc("claim_instagram_events", {
    p_batch: batchSize,
    p_lock_seconds: QUEUE.lockSeconds,
    p_max_attempts: QUEUE.maxAttempts,
  })
  if (error) throw error

  let processed = 0
  let failed = 0
  for (const row of (data ?? []) as EventRow[]) {
    try {
      await processEvent(db, row)
      processed++
    } catch (err) {
      failed++
      console.error(`Instagram event ${row.id} failed, attempt ${row.attempts}`, err)
      const providerError = err instanceof ProviderError ? err : null
      const retryable = providerError ? providerError.details.retryable : isTransportError(err)
      const message = (err instanceof Error ? err.message : String(err)).slice(0, 500)

      if (retryable && row.attempts < QUEUE.maxAttempts) {
        // Meta's own wait if it gave one, otherwise a backoff that grows with each attempt.
        const wait = Math.min(providerError?.details.retryAfterSeconds ?? 30 * 2 ** (row.attempts - 1), QUEUE.maxRetryDelaySeconds)
        await db
          .from("instagram_events")
          .update({ process_after: new Date(Date.now() + wait * 1000).toISOString(), locked_until: null, last_error: message })
          .eq("id", row.id)
      } else {
        await db
          .from("instagram_events")
          .update({ processed_at: new Date().toISOString(), locked_until: null, last_error: message })
          .eq("id", row.id)
      }
    }
  }
  return { processed, failed }
}

async function processEvent(db: Db, eventRow: EventRow) {
  if (eventRow.processed_at || !eventRow.connection_id) return
  const event = eventRow.payload

  const { data: connection, error: connectionError } = await db
    .from("instagram_connections")
    .select("id, external_account_id, username, status, instagram_connection_credentials(access_token_encrypted)")
    .eq("id", eventRow.connection_id)
    .single()
  if (connectionError) throw connectionError

  const credentials = connection.instagram_connection_credentials as
    | { access_token_encrypted: string }
    | { access_token_encrypted: string }[]
    | null
  const credential = Array.isArray(credentials) ? credentials[0] : credentials

  if (connection.status === "active" && credential) {
    const actions = instagramActions(decrypt(credential.access_token_encrypted), connection.external_account_id)
    const contact = await upsertContact(db, connection.id, event)
    const conn: Connection = { id: connection.id, username: connection.username }

    const resumeRef =
      event.type === "button.clicked"
        ? event.data.payload
        : event.type === "message.received"
          ? event.data.quickReplyPayload
          : undefined
    const ref = resumeRef ? decodePayload(resumeRef) : null

    if (ref) await resumeRun(db, ref, conn, actions, contact)
    else await startMatchingRuns(db, eventRow.id, conn, event, actions, contact)
  }

  const { error: updateError } = await db
    .from("instagram_events")
    .update({ processed_at: new Date().toISOString(), locked_until: null, last_error: null })
    .eq("id", eventRow.id)
  if (updateError) throw updateError
}

/** Only messaging the account opens Instagram's 24-hour reply window. A comment does not. */
const WINDOW_OPENING_EVENTS = new Set(["message.received", "story.reply", "story.mention", "button.clicked"])

async function upsertContact(db: Db, connectionId: string, event: NormalizedEvent): Promise<Contact> {
  const now = new Date().toISOString()
  const { data, error } = await db
    .from("instagram_contacts")
    .upsert(
      {
        connection_id: connectionId,
        external_user_id: event.contact.externalUserId,
        ...(event.contact.username ? { username: event.contact.username } : {}),
        last_interaction_at: now,
        ...(WINDOW_OPENING_EVENTS.has(event.type) ? { last_messaged_at: now } : {}),
      },
      { onConflict: "connection_id,external_user_id" },
    )
    .select("id, connection_id, external_user_id, username, display_name, email")
    .single()
  if (error) throw error
  return data
}

function triggerMatches(automation: { trigger_type: string; trigger_config: unknown }, event: NormalizedEvent): boolean {
  if (event.type === "comment.created") {
    const config = triggerConfigSchemas["comment.created"].safeParse(automation.trigger_config)
    if (!config.success) return false
    if (config.data.mediaIds.length && !config.data.mediaIds.includes(event.data.mediaId)) return false
    return matchesKeywords(event.data.text, config.data)
  }
  if (event.type === "message.received" || event.type === "story.reply") {
    const config = triggerConfigSchemas[event.type].safeParse(automation.trigger_config)
    return config.success && matchesKeywords(event.data.text ?? "", config.data)
  }
  if (event.type === "story.mention") return true
  if (event.type === "live_comment.created") {
    const config = triggerConfigSchemas["live_comment.created"].safeParse(automation.trigger_config)
    return config.success && matchesKeywords(event.data.text, config.data)
  }
  return false
}

async function startMatchingRuns(
  db: Db,
  eventId: number,
  connection: Connection,
  event: NormalizedEvent,
  actions: InstagramActions,
  contact: Contact,
) {
  if (!isTriggerType(event.type)) return

  const { data: automations, error } = await db
    .from("instagram_automations")
    .select("id, trigger_type, trigger_config, flow")
    .eq("connection_id", connection.id)
    .eq("trigger_type", event.type)
    .eq("status", "active")
    .order("created_at", { ascending: true })
  if (error) throw error

  // The oldest win, so which ones run is stable rather than random.
  const matching = automations.filter((a) => triggerMatches(a, event)).slice(0, RUNS.maxRunsPerEvent)

  for (const automation of matching) {
    const flow = flowSchema.safeParse(automation.flow)
    if (!flow.success || !flow.data.start) continue

    const context: RunContext = {
      eventType: event.type,
      triggerText: "text" in event.data ? event.data.text : undefined,
      ...(event.type === "comment.created" || event.type === "live_comment.created"
        ? { commentId: event.data.commentId, mediaId: event.data.mediaId }
        : {}),
    }

    const { data: inserted, error: insertError } = await db
      .from("instagram_automation_runs")
      .upsert(
        {
          automation_id: automation.id,
          contact_id: contact.id,
          event_id: eventId,
          current_step_id: flow.data.start,
          context,
        },
        { onConflict: "automation_id,event_id", ignoreDuplicates: true },
      )
      .select()
      .maybeSingle()
    if (insertError) throw insertError

    let run = inserted as Run | null
    if (!run) {
      // Job retry: continue a run interrupted mid-flow, skip anything already settled.
      const { data: existing, error: existingError } = await db
        .from("instagram_automation_runs")
        .select()
        .eq("automation_id", automation.id)
        .eq("event_id", eventId)
        .single()
      if (existingError) throw existingError
      if (existing.status !== "running") continue
      run = existing as Run
    }

    await executeRun({ db, connection, run, flow: flow.data, actions, contact, context: run.context }, run.current_step_id)
  }
}

async function resumeRun(
  db: Db,
  ref: { runId: string; stepId: string; optionId: string },
  connection: Connection,
  actions: InstagramActions,
  contact: Contact,
) {
  // Atomic claim so a double tap can't resume the same run twice.
  const { data: run, error } = await db
    .from("instagram_automation_runs")
    .update({ status: "running", waiting_for: null })
    .eq("id", ref.runId)
    .eq("contact_id", contact.id)
    .eq("status", "waiting")
    .select("*, instagram_automations(flow)")
    .maybeSingle()
  if (error) throw error
  if (!run) return
  const { instagram_automations: automation, ...runRow } = run as Run & { instagram_automations: { flow: unknown } | null }
  if (!automation) return

  const flow = flowSchema.safeParse(automation.flow)
  const step = flow.success ? flow.data.steps[ref.stepId] : undefined
  const option =
    step?.type === "send_message"
      ? [...step.buttons, ...step.quickReplies].find((o) => o.id === ref.optionId && "next" in o)
      : undefined

  if (!flow.success || !option || !("next" in option)) {
    await db.from("instagram_automation_runs").update({ status: "waiting" }).eq("id", run.id)
    return
  }

  await logStep(db, runRow.id, ref.stepId, "option_selected", "completed", { optionId: option.id, title: option.title })
  await executeRun(
    { db, connection, run: runRow, flow: flow.data, actions, contact, context: runRow.context },
    option.next,
  )
}

async function executeRun(execution: Execution, fromStepId: string | null) {
  const { db, connection, run, flow, actions, contact } = execution
  let context = execution.context
  let stepId = fromStepId
  let count = 0

  // A contact who has only commented has no name on record, so the first message that wants one
  // asks Instagram for it, once per run. Meta may refuse before a DM; then the variable is empty.
  let person = contact
  let askedForName = false
  const personalise = async (text: string): Promise<string> => {
    if (!person.display_name && !askedForName && needsName(text)) {
      askedForName = true
      try {
        const profile = await actions.getContactProfile(contact.external_user_id)
        if (profile.displayName || profile.username) {
          person = {
            ...person,
            display_name: profile.displayName ?? person.display_name,
            username: profile.username ?? person.username,
          }
          await db
            .from("instagram_contacts")
            .update({
              ...(profile.username ? { username: profile.username } : {}),
              ...(profile.displayName ? { display_name: profile.displayName } : {}),
            })
            .eq("id", contact.id)
        }
      } catch (err) {
        console.warn("Could not fetch the contact's name for a message", err)
      }
    }
    return fillVariables(text, person)
  }

  // Set when a message offers tappable options: the run ends up waiting on that step, but the
  // steps after it (such as the public reply) still run first.
  let pendingWait: string | null = null

  while (stepId) {
    const currentStepId: string = stepId
    const step = flow.steps[currentStepId]
    if (!step || ++count > RUNS.maxStepsPerRun) {
      await finishRun(db, run.id, context, "failed", step ? "Step limit exceeded" : `Missing step "${stepId}"`)
      return
    }
    await updateRun(db, run.id, { current_step_id: currentStepId, context })

    try {
      if (step.type === "reply_comment") {
        if (!context.commentId) throw new Error("Comment reply needs a comment trigger")
        const text = await personalise(step.texts[Math.floor(Math.random() * step.texts.length)])
        const result = await actions.replyToComment(context.commentId, text)
        await logStep(db, run.id, currentStepId, step.type, "completed", { replyId: result.id, text })
        stepId = step.next
      } else if (step.type === "send_message") {
        // The first DM after a comment must be a private reply addressed to the comment.
        const usePrivateReply = Boolean(context.commentId) && !context.privateReplySent

        // One DM per person per post per automation: commenting fifty times is not fifty DMs.
        if (usePrivateReply && context.mediaId) {
          const { data: already } = await db
            .from("instagram_private_replies")
            .select("sent_at")
            .eq("automation_id", run.automation_id)
            .eq("contact_id", contact.id)
            .eq("media_id", context.mediaId)
            .maybeSingle()
          if (already) {
            context = { ...context, skippedReason: "private_reply_cap" }
            await finishRun(db, run.id, context, "skipped", "They have already had a DM about this post")
            return
          }
        }

        const text = await personalise(step.text)
        const result = await actions.sendMessage(
          usePrivateReply ? { commentId: context.commentId! } : { contactExternalId: contact.external_user_id },
          {
            text,
            buttons: step.buttons.flatMap((b): MessageButton[] => {
              if (b.type === "url") return [{ type: "url", title: b.title, url: b.url }]
              if (b.type === "profile") {
                // No handle, no link. Dropping the button beats sending one that goes nowhere.
                return connection.username ? [{ type: "url", title: b.title, url: profileUrl(connection.username) }] : []
              }
              return [{ type: "postback", title: b.title, payload: encodePayload(run.id, currentStepId, b.id) }]
            }),
            quickReplies: step.quickReplies.map((q) => ({
              title: q.title,
              payload: encodePayload(run.id, currentStepId, q.id),
            })),
          },
        )
        if (usePrivateReply) {
          context = { ...context, privateReplySent: true }
          if (context.mediaId) {
            const { error: markError } = await db.from("instagram_private_replies").upsert(
              { automation_id: run.automation_id, contact_id: contact.id, media_id: context.mediaId },
              { onConflict: "automation_id,contact_id,media_id", ignoreDuplicates: true },
            )
            if (markError) console.error("Could not record the private reply", markError)
          }
        }
        await logStep(db, run.id, currentStepId, step.type, "completed", {
          messageId: result.messageId,
          privateReply: usePrivateReply,
          text,
          buttons: [...step.buttons.map((b) => b.title), ...step.quickReplies.map((q) => q.title)],
        })

        if (step.buttons.some((b) => b.type === "postback") || step.quickReplies.length) {
          pendingWait = currentStepId
        }
        stepId = step.next
      } else {
        // check_follow. Capped per run: someone who never intends to follow can tap all afternoon.
        const { count: checks } = await db
          .from("instagram_automation_run_steps")
          .select("id", { count: "exact", head: true })
          .eq("run_id", run.id)
          .eq("step_type", "check_follow")
          .eq("status", "completed")
        if ((checks ?? 0) >= 5) {
          context = { ...context, skippedReason: "follow_check_cap" }
          await finishRun(db, run.id, context, "skipped", `Checked ${checks} times whether they follow; not checking again`)
          return
        }

        let profile = await actions.getContactProfile(contact.external_user_id)
        const rechecked = profile.followsAccount !== true
        if (rechecked) {
          await new Promise((resolve) => setTimeout(resolve, RUNS.followRecheckDelayMs))
          profile = await actions.getContactProfile(contact.external_user_id)
        }
        const follows = profile.followsAccount === true
        await db
          .from("instagram_contacts")
          .update({
            follows_account: profile.followsAccount ?? null,
            follows_checked_at: new Date().toISOString(),
            ...(profile.username ? { username: profile.username } : {}),
            ...(profile.displayName ? { display_name: profile.displayName } : {}),
            ...(profile.avatarUrl ? { avatar_url: profile.avatarUrl } : {}),
          })
          .eq("id", contact.id)
        await logStep(db, run.id, currentStepId, step.type, "completed", { follows, rechecked })
        stepId = follows ? step.ifFollows : step.ifNotFollows
      }
    } catch (err) {
      const providerError = err instanceof ProviderError ? err : null
      // What the business reads in Activity: why it didn't land, not Instagram's raw text.
      const explanation = providerError ? providerError.friendlyMessage : err instanceof Error ? err.message : String(err)

      await logStep(
        db,
        run.id,
        currentStepId,
        step.type,
        "failed",
        { reason: providerError?.details.reason ?? null, detail: providerError?.message ?? null },
        explanation,
      )
      if (providerError?.details.authError) await markConnectionUnusable(connection.id, "expired")
      // Retryable: leave the run "running" on this step and let the queue try the event again.
      if (providerError?.details.retryable || (!providerError && isTransportError(err))) {
        await updateRun(db, run.id, { context })
        throw err
      }
      // A failed DM stops the run, so no public reply points at a message that never arrived.
      await finishRun(db, run.id, context, "failed", explanation)
      return
    }
  }

  if (pendingWait) {
    await updateRun(db, run.id, { status: "waiting", context, waiting_for: { stepId: pendingWait } })
    return
  }

  await finishRun(db, run.id, context, "completed")
}

async function updateRun(
  db: Db,
  runId: string,
  fields: { current_step_id?: string; status?: string; context?: RunContext; waiting_for?: unknown },
) {
  const { error } = await db.from("instagram_automation_runs").update(fields).eq("id", runId)
  if (error) throw error
}

// "skipped" is a run that correctly did nothing — the rules said not to.
async function finishRun(
  db: Db,
  runId: string,
  context: RunContext,
  status: "completed" | "failed" | "skipped",
  error?: string,
) {
  const { error: updateError } = await db
    .from("instagram_automation_runs")
    .update({
      status,
      context,
      current_step_id: null,
      waiting_for: null,
      error: error ?? null,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)
  if (updateError) throw updateError
}

async function logStep(
  db: Db,
  runId: string,
  stepId: string,
  stepType: string,
  status: "completed" | "failed",
  output: Record<string, unknown>,
  error?: string,
) {
  const { error: insertError } = await db.from("instagram_automation_run_steps").insert({
    run_id: runId,
    step_id: stepId,
    step_type: stepType,
    status,
    output,
    error: error ?? null,
  })
  if (insertError) throw insertError
}
