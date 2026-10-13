import { z } from "zod"
import type { Flow, TriggerType } from "@/lib/instagram/flow"

// Each automation is edited as a form ("template") and compiled into a step graph for the
// engine. Shared by the editor (client) and the save action (server).

const message = z.string().trim().min(1, "Message can't be empty").max(640, "Messages can be up to 640 characters")
// Kept loose so a switched-off action can hold half-filled fields; anything switched on is
// checked in the refinements below.
const urlButton = z.object({ title: z.string().trim().max(20).default(""), url: z.string().trim().default("") })
const urlButtons = z.array(urlButton).max(3, "Up to 3 buttons").default([])
const replyText = z.string().trim().max(2200)

type ButtonInput = { title: string; url: string }
type Issue = { code: "custom"; message: string; path: (string | number)[] }

function buttonIssues(buttons: ButtonInput[], path: (string | number)[]): Issue[] {
  return buttons.flatMap((button, index) => {
    if (!button.title.trim()) {
      return [{ code: "custom" as const, message: "Button label can't be empty", path: [...path, index, "title"] }]
    }
    if (!/^https?:\/\/.+/.test(button.url)) {
      return [
        { code: "custom" as const, message: "Button links need a full URL, like https://…", path: [...path, index, "url"] },
      ]
    }
    return []
  })
}

/** One option on a menu: its label, what is sent when it is tapped, and any links on that reply. */
const quickReply = z.object({
  title: z.string().trim().max(20).default(""),
  reply: z.string().trim().max(640).default(""),
  buttons: z.array(urlButton).max(3, "Up to 3 buttons").default([]),
})
const quickReplies = z.array(quickReply).max(13, "Up to 13 options").default([])

/**
 * Chips sit under the message and vanish once tapped; buttons stay in the thread. Instagram
 * allows 3 buttons and 13 chips, which is why the choice is not cosmetic.
 */
const menuStyle = z.enum(["chips", "buttons"]).default("chips")

function quickReplyIssues(
  items: { title: string; reply: string; buttons?: ButtonInput[] }[],
  path: (string | number)[],
  style: "chips" | "buttons" = "chips",
): Issue[] {
  const issues = items.flatMap((item, index) => {
    if (!item.title.trim()) {
      return [{ code: "custom" as const, message: "Give the option a label", path: [...path, index, "title"] }]
    }
    if (!item.reply.trim()) {
      return [{ code: "custom" as const, message: "Write what's sent when it's tapped", path: [...path, index, "reply"] }]
    }
    return buttonIssues(item.buttons ?? [], [...path, index, "buttons"])
  })
  if (style === "buttons" && items.length > 3) {
    issues.push({
      code: "custom" as const,
      message: "Instagram allows 3 buttons on a message. Use chips for more than that.",
      path: [...path],
    })
  }
  return issues
}

const keywordTrigger = z.object({
  keywords: z.array(z.string().trim().min(1)).default([]),
  match: z.enum(["contains", "exact"]).default("contains"),
})

const commentTrigger = keywordTrigger.extend({
  mediaIds: z.array(z.string()).default([]),
})

const commentActionsValues = z
  .object({
    trigger: commentTrigger,
    dm: z.object({
      enabled: z.boolean(),
      message: replyText.default(""),
      buttons: urlButtons,
      quickReplies,
      menuStyle,
    }),
    // Only meaningful alongside a DM: the DM asks them to follow, then this decides what they get.
    followGate: z.object({
      enabled: z.boolean(),
      confirmButton: z.string().trim().max(20).default("I followed"),
      profileButton: z.boolean().default(true),
      profileButtonLabel: z.string().trim().max(20).default("View profile"),
      rewardMessage: replyText.default(""),
      rewardButtons: urlButtons,
      notFollowingMessage: replyText.default(""),
    }),
    publicReply: z.object({
      enabled: z.boolean(),
      texts: z.array(replyText).default([]),
    }),
  })
  .superRefine((v, ctx) => {
    const fail = (message: string, path: string[]) => ctx.addIssue({ code: "custom", message, path })

    if (!v.dm.enabled && !v.publicReply.enabled) {
      fail("Pick at least one action: send a DM, reply publicly, or both", ["dm", "enabled"])
    }
    if (v.dm.enabled && !v.dm.message.trim()) fail("Write the DM, or turn the DM off", ["dm", "message"])
    if (v.dm.enabled && v.dm.message.length > 640) fail("Messages can be up to 640 characters", ["dm", "message"])
    if (v.publicReply.enabled && !v.publicReply.texts.some((t) => t.trim())) {
      fail("Write a public reply, or turn public replies off", ["publicReply", "texts"])
    }
    if (v.followGate.enabled && !v.dm.enabled) {
      fail("A follow check needs a DM, because that's where they tap the button", ["followGate", "enabled"])
    }
    if (v.followGate.enabled) {
      if (!v.followGate.confirmButton.trim()) fail("Give the button a label", ["followGate", "confirmButton"])
      if (v.followGate.profileButton && !v.followGate.profileButtonLabel.trim()) {
        fail("Give the profile button a label", ["followGate", "profileButtonLabel"])
      }
      if (!v.followGate.rewardMessage.trim()) fail("Write the reward message", ["followGate", "rewardMessage"])
      if (!v.followGate.notFollowingMessage.trim()) {
        fail("Write what they see when they haven't followed yet", ["followGate", "notFollowingMessage"])
      }
      for (const issue of buttonIssues(v.followGate.rewardButtons, ["followGate", "rewardButtons"])) ctx.addIssue(issue)
    }
    // The DM's own link buttons are replaced by the confirm button when the gate is on.
    if (v.dm.enabled && !v.followGate.enabled) {
      if (v.dm.buttons.length && v.dm.quickReplies.length) {
        fail("A message can carry link buttons or quick replies, not both", ["dm", "quickReplies"])
      }
      for (const issue of buttonIssues(v.dm.buttons, ["dm", "buttons"])) ctx.addIssue(issue)
      for (const issue of quickReplyIssues(v.dm.quickReplies, ["dm", "quickReplies"], v.dm.menuStyle)) ctx.addIssue(issue)
    }
  })

export const automationTemplateSchema = z.discriminatedUnion("template", [
  z.object({ template: z.literal("comment_actions"), values: commentActionsValues }),
  z.object({
    template: z.literal("story_dm"),
    values: z
      .object({
        // Which of the two story events to answer; they need different wiring.
        on: z.enum(["reply", "mention"]).default("reply"),
        trigger: keywordTrigger,
        message,
        buttons: urlButtons,
      })
      .superRefine((v, ctx) => {
        for (const issue of buttonIssues(v.buttons, ["buttons"])) ctx.addIssue(issue)
      }),
  }),
  z.object({
    template: z.literal("live_comment_dm"),
    values: z
      .object({ trigger: keywordTrigger, message, buttons: urlButtons })
      .superRefine((v, ctx) => {
        for (const issue of buttonIssues(v.buttons, ["buttons"])) ctx.addIssue(issue)
      }),
  }),
  z.object({
    template: z.literal("dm_keyword"),
    values: z
      .object({ trigger: keywordTrigger, message, buttons: urlButtons, quickReplies, menuStyle })
      .superRefine((v, ctx) => {
        if (v.buttons.length && v.quickReplies.length) {
          ctx.addIssue({ code: "custom", message: "A message can carry link buttons or a menu, not both", path: ["quickReplies"] })
        }
        for (const issue of buttonIssues(v.buttons, ["buttons"])) ctx.addIssue(issue)
        for (const issue of quickReplyIssues(v.quickReplies, ["quickReplies"], v.menuStyle)) ctx.addIssue(issue)
      }),
  }),
])

export type AutomationTemplate = z.infer<typeof automationTemplateSchema>
export type AutomationTemplateInput = z.input<typeof automationTemplateSchema>
export type TemplateKey = AutomationTemplate["template"]

export const TEMPLATES: Record<TemplateKey, { name: string; description: string; triggerType: TriggerType }> = {
  comment_actions: {
    name: "Comment Automation",
    description: "When someone comments: DM them, reply publicly, and optionally check they follow you.",
    triggerType: "comment.created",
  },
  story_dm: {
    name: "Story Replies and Mentions",
    description: "DM someone back when they reply to your story or mention you in theirs.",
    triggerType: "story.reply",
  },
  dm_keyword: {
    name: "DM Keyword Reply",
    description: "Instantly answer DMs that contain a keyword.",
    triggerType: "message.received",
  },
  live_comment_dm: {
    name: "Live Comments",
    description: "DM people who comment during your Live. Instagram only allows it while you're on air.",
    triggerType: "live_comment.created",
  },
}

export function isTemplateKey(value: unknown): value is TemplateKey {
  return typeof value === "string" && value in TEMPLATES
}

export function defaultTemplateInput(template: TemplateKey): AutomationTemplateInput {
  if (template === "live_comment_dm") {
    return {
      template,
      values: {
        trigger: { keywords: ["LINK"], match: "contains" },
        message: "Thanks for joining live! Here's the link I mentioned.",
        buttons: [],
      },
    }
  }
  if (template === "dm_keyword") {
    return {
      template,
      values: {
        trigger: { keywords: ["PRICE"], match: "contains" },
        message: "Thanks for asking! Here are our prices.",
        buttons: [],
        quickReplies: [],
        menuStyle: "chips",
      },
    }
  }
  if (template === "story_dm") {
    return {
      template,
      values: { on: "reply", trigger: { keywords: [], match: "contains" }, message: "Thanks for watching! Here's the link.", buttons: [] },
    }
  }
  return {
    template: "comment_actions",
    values: {
      trigger: { mediaIds: [], keywords: ["LINK"], match: "contains" },
      dm: {
        enabled: true,
        message: "Hey {first_name}! Here's the link you asked for.",
        buttons: [{ title: "Open link", url: "" }],
        quickReplies: [],
        menuStyle: "chips",
      },
      followGate: {
        enabled: false,
        confirmButton: "I followed",
        profileButton: true,
        profileButtonLabel: "View profile",
        rewardMessage: "Thanks for following! Here's your link.",
        rewardButtons: [{ title: "Get the link", url: "" }],
        notFollowingMessage: "Looks like you're not following yet. Follow us, then tap the button again.",
      },
      publicReply: { enabled: true, texts: ["Check your DMs!", "Sent you a DM 📩"] },
    },
  }
}

/** What the editor should open for a saved automation, filling in fields added since. */
export function templateInputFromStored(template: string | null, values: unknown): AutomationTemplateInput | null {
  if (!isTemplateKey(template)) return null
  const defaults = defaultTemplateInput(template)
  const stored = (values ?? {}) as Record<string, unknown>
  if (template === "comment_actions") {
    const d = defaults.values as Extract<AutomationTemplateInput, { template: "comment_actions" }>["values"]
    const s = stored as Partial<typeof d>
    return {
      template,
      values: {
        trigger: s.trigger ?? d.trigger,
        dm: { ...d.dm, ...s.dm },
        followGate: { ...d.followGate, ...s.followGate },
        publicReply: { ...d.publicReply, ...s.publicReply },
      },
    }
  }
  return { ...defaults, values: { ...defaults.values, ...stored } } as AutomationTemplateInput
}

function toButtons(buttons: { title: string; url: string }[]) {
  return buttons.map((b, i) => ({ type: "url" as const, id: `link${i + 1}`, title: b.title, url: b.url }))
}

type MenuOption = { title: string; reply: string; buttons?: { title: string; url: string }[] }

/**
 * A menu on a message: one step per option, shown as buttons or chips. Both resume the run at the
 * option's step. Returns what the carrying message should hold; option steps go into `steps`.
 */
function menuOn(steps: Flow["steps"], options: MenuOption[], style: "chips" | "buttons") {
  options.forEach((option, index) => {
    steps[`qr${index + 1}`] = {
      type: "send_message",
      text: option.reply,
      buttons: toButtons(option.buttons ?? []),
      quickReplies: [],
      next: null,
    }
  })
  const asButtons = style === "buttons"
  return {
    buttons: asButtons
      ? options.map((o, i) => ({ type: "postback" as const, id: `qr${i + 1}`, title: o.title, next: `qr${i + 1}` }))
      : [],
    quickReplies: asButtons ? [] : options.map((o, i) => ({ id: `qr${i + 1}`, title: o.title, next: `qr${i + 1}` })),
  }
}

export function buildAutomation(input: AutomationTemplate): {
  triggerType: TriggerType
  triggerConfig: Record<string, unknown>
  flow: Flow
} {
  const triggerType = TEMPLATES[input.template].triggerType

  if (input.template === "live_comment_dm") {
    const { trigger, message: text, buttons } = input.values
    return {
      triggerType,
      triggerConfig: trigger,
      flow: { start: "dm", steps: { dm: { type: "send_message", text, buttons: toButtons(buttons), quickReplies: [], next: null } } },
    }
  }

  if (input.template === "dm_keyword") {
    const { trigger, message, buttons, quickReplies: options, menuStyle } = input.values
    const steps: Flow["steps"] = {}
    const menu = menuOn(steps, options, menuStyle)
    steps.dm = {
      type: "send_message",
      text: message,
      buttons: menu.buttons.length ? menu.buttons : options.length ? [] : toButtons(buttons),
      quickReplies: menu.quickReplies,
      next: null,
    }
    return { triggerType, triggerConfig: trigger, flow: { start: "dm", steps } }
  }

  if (input.template === "story_dm") {
    const { on, trigger, message: text, buttons } = input.values
    return {
      triggerType: on === "mention" ? "story.mention" : "story.reply",
      triggerConfig: on === "mention" ? {} : trigger,
      flow: { start: "dm", steps: { dm: { type: "send_message", text, buttons: toButtons(buttons), quickReplies: [], next: null } } },
    }
  }

  const { trigger, dm, followGate, publicReply } = input.values
  const replyTexts = publicReply.texts.filter((t) => t.trim())
  const withReply = publicReply.enabled && replyTexts.length > 0
  const steps: Flow["steps"] = {}

  // The public reply goes out only after the DM, so nobody is told to "check your DMs" for a
  // message Instagram refused to deliver.
  if (withReply) steps.reply = { type: "reply_comment", texts: replyTexts, next: null }

  if (!dm.enabled) {
    return { triggerType, triggerConfig: trigger, flow: { start: "reply", steps } }
  }

  const confirm = { type: "postback" as const, id: "confirm", title: followGate.confirmButton, next: "check" }
  const gateButtons = followGate.profileButton
    ? [{ type: "profile" as const, id: "profile", title: followGate.profileButtonLabel }, confirm]
    : [confirm]
  // A menu is only offered when there is no follow gate: the gate owns the DM's buttons.
  const options = followGate.enabled ? [] : dm.quickReplies
  const menu = menuOn(steps, options, dm.menuStyle)

  steps.dm = {
    type: "send_message",
    text: dm.message,
    buttons: followGate.enabled
      ? gateButtons
      : menu.buttons.length
        ? menu.buttons
        : options.length
          ? []
          : toButtons(dm.buttons),
    quickReplies: menu.quickReplies,
    next: withReply ? "reply" : null,
  }

  if (followGate.enabled) {
    steps.check = { type: "check_follow", ifFollows: "reward", ifNotFollows: "nudge" }
    steps.reward = {
      type: "send_message",
      text: followGate.rewardMessage,
      buttons: toButtons(followGate.rewardButtons),
      quickReplies: [],
      next: null,
    }
    steps.nudge = {
      type: "send_message",
      text: followGate.notFollowingMessage,
      buttons: gateButtons,
      quickReplies: [],
      next: null,
    }
  }

  return { triggerType, triggerConfig: trigger, flow: { start: "dm", steps } }
}
