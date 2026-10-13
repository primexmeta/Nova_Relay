import { z } from "zod"
import type { EventType } from "@/lib/instagram/types"

// The step graph an automation runs. Shared by the engine (server) and the editor (client),
// so nothing here may touch the server.

// Ids end up inside button payloads, so keep them to a safe character set.
const id = z.string().regex(/^[A-Za-z0-9_-]{1,40}$/, "Use letters, numbers, - or _")
const next = id.nullable().default(null)
const optionTitle = z.string().trim().min(1).max(20)

const buttonSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("url"), id, title: optionTitle, url: z.url() }),
  z.object({ type: z.literal("postback"), id, title: optionTitle, next }),
  // A link to the connected account's own profile. Resolved at send time, so a rename can't
  // leave a follow gate pointing at a profile that no longer exists.
  z.object({ type: z.literal("profile"), id, title: optionTitle }),
])

const quickReplySchema = z.object({ id, title: optionTitle, next })

const stepSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("reply_comment"),
    texts: z.array(z.string().trim().min(1).max(2200)).min(1),
    next,
  }),
  z.object({
    type: z.literal("send_message"),
    text: z.string().trim().min(1).max(640),
    buttons: z.array(buttonSchema).max(3).default([]),
    quickReplies: z.array(quickReplySchema).max(13).default([]),
    next,
  }),
  z.object({
    type: z.literal("check_follow"),
    ifFollows: next,
    ifNotFollows: next,
  }),
])

export function branchesOf(step: Step): (string | null)[] {
  switch (step.type) {
    case "check_follow":
      return [step.ifFollows, step.ifNotFollows]
    case "send_message":
      return [
        step.next,
        ...step.buttons.map((b) => (b.type === "postback" ? b.next : null)),
        ...step.quickReplies.map((q) => q.next),
      ]
    default:
      return [step.next]
  }
}

export const flowSchema = z
  .object({
    start: id.nullable(),
    steps: z.record(id, stepSchema),
  })
  .superRefine((flow, ctx) => {
    const exists = (ref: string | null) => ref === null || ref in flow.steps
    if (!exists(flow.start)) ctx.addIssue({ code: "custom", message: `Start step "${flow.start}" does not exist` })

    for (const [stepId, step] of Object.entries(flow.steps)) {
      for (const ref of branchesOf(step)) {
        if (!exists(ref)) ctx.addIssue({ code: "custom", message: `Step "${stepId}" points to missing step "${ref}"` })
      }
      if (step.type === "send_message" && step.buttons.length && step.quickReplies.length) {
        ctx.addIssue({ code: "custom", message: `Step "${stepId}" can have buttons or quick replies, not both` })
      }
    }
  })

const keywordFilter = z.object({
  keywords: z.array(z.string().trim().min(1, "A keyword can't be blank")).default([]),
  match: z.enum(["contains", "exact"]).default("contains"),
})

export const triggerConfigSchemas = {
  "comment.created": keywordFilter.extend({ mediaIds: z.array(z.string()).default([]) }),
  "message.received": keywordFilter,
  "story.reply": keywordFilter,
  // Being mentioned is the whole trigger — there's nothing to filter on.
  "story.mention": z.object({}),
  // No post picker: a Live cannot be chosen before it exists. Keywords only.
  "live_comment.created": keywordFilter,
} satisfies Partial<Record<EventType, z.ZodType>>

export type TriggerType = keyof typeof triggerConfigSchemas
export type Flow = z.infer<typeof flowSchema>
export type Step = z.infer<typeof stepSchema>

export const TRIGGER_LABELS: Record<TriggerType, string> = {
  "comment.created": "Comment on a post or reel",
  "message.received": "Direct message",
  "story.reply": "Story reply",
  "story.mention": "Story mention",
  "live_comment.created": "Live comment",
}

export function isTriggerType(value: string): value is TriggerType {
  return value in triggerConfigSchemas
}

export function matchesKeywords(text: string, config: z.infer<typeof keywordFilter>): boolean {
  if (!config.keywords.length) return true
  const normalized = text.trim().toLowerCase()
  return config.keywords.some((keyword) => {
    const k = keyword.toLowerCase()
    return config.match === "exact" ? normalized === k : normalized.includes(k)
  })
}

const PAYLOAD_PREFIX = "mkt"

export function encodePayload(runId: string, stepId: string, optionId: string): string {
  return [PAYLOAD_PREFIX, runId, stepId, optionId].join("|")
}

export function decodePayload(payload: string): { runId: string; stepId: string; optionId: string } | null {
  const [prefix, runId, stepId, optionId, ...rest] = payload.split("|")
  if (prefix !== PAYLOAD_PREFIX || rest.length || !z.uuid().safeParse(runId).success) return null
  if (!id.safeParse(stepId).success || !id.safeParse(optionId).success) return null
  return { runId, stepId, optionId }
}
