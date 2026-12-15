import type { ExampleMap, ExampleResponse } from "./types"

// Examples for the Automations routes (/v1/automations/*, /v1/flows). Shapes follow server/routes/src/automationRoutes.ts,
// flowRoutes.ts and the functions they call in server/data/src/automation and server/automations. Values are made up.

// Pretty JSON, 2-space indent. Used instead of hand-written text because many bodies hold emoji and line breaks.
const j = (v: unknown): string => JSON.stringify(v, null, 2)

const err = (status: number, error: string, message: string, when: string): ExampleResponse => ({ status, when, body: j({ error, message }) })
const bad = (message: string, when: string) => err(400, "invalid_input", message, when)
const notConnected = err(503, "not_ready", "WhatsApp is not connected", "The WhatsApp session is not linked or not ready.")
const configNotObject = bad("config must be an object", "config is given but is not a JSON object.")

const FLOW_ID = "5c8e1f4a-7b2d-4e9c-a3f6-0d1b2c3e4f5a"
const ENROLLMENT_ID = "e2a4c6d8-1f3b-4a5c-9e7d-8b0a2c4e6f81"
const GROUP_ID = "120363041234567890@g.us"
const GROUP_ID_2 = "120363049876543210@g.us"

// ─── Shared sample data ─────────────────────────────────────────────────────

const promptConfig = {
  business_name: "Sharma Bakery",
  business_type: "Bakery and cafe",
  system_prompt: "You answer WhatsApp questions for Sharma Bakery in Pune. Be warm and brief. Take cake orders by asking for the flavour, size and pickup date.",
  knowledge_base: "Open Mon-Sat 8am to 9pm. 1 kg chocolate truffle cake: Rs 850. Custom cakes need 2 days notice. Free delivery within 5 km on orders over Rs 1,000.",
  tone: "friendly",
  response_length: "short",
  language: "auto",
  use_emojis: true,
  allowed_topics: ["cakes", "orders", "delivery", "timings"],
  restricted_topics: ["politics"],
  fallback_mode: "reply",
  fallback_message: "Sorry, I can only help with questions about our bakery.",
  reply_delay_seconds: 30,
  active_hours: { enabled: false, timezone: "Asia/Kolkata", days: ["mon", "tue", "wed", "thu", "fri", "sat"], start: "10:00", end: "19:00" },
  excluded_numbers: [],
  handover: { enabled: true, keywords: ["human", "agent", "talk to person"], message: "Sure! A team member will reply to you shortly. 🙏", pause_hours: 12 },
}

const faqConfig = {
  trigger: "any",
  trigger_keywords: ["hi", "hello", "menu", "help"],
  welcome_message: "Hi {{name}}! 👋 Welcome to Sharma Bakery. How can we help you today?",
  menu_title: "Choose a question 👇",
  menu_style: "poll",
  questions: [
    { id: "q1", question: "What are your timings?", answer: "We are open Mon-Sat, 8am to 9pm.", children: [] },
    { id: "q2", question: "Do you deliver?", answer: "Yes, free delivery within 5 km on orders over Rs 1,000.", children: [] },
  ],
  quote_question: true,
  follow_up_message: "Anything else I can help with? 👇",
  no_match_message: "Sorry, I didn't get that. Please pick one of the options 👇",
  main_menu_option: { enabled: true, label: "🏠 Main menu" },
  human_option: { enabled: true, label: "👤 Talk to a human", message: "Sure! A team member will reply to you shortly. 🙏", pause_hours: 12 },
  end_option: { enabled: true, label: "✅ That's all, thanks", message: "Happy to help! Message us anytime. 😊" },
  session_timeout_minutes: 30,
  excluded_numbers: [],
}

const commandsConfig = {
  prefix: "/",
  commands: [
    {
      id: "c1",
      name: "price",
      aliases: ["prices"],
      description: "Cake price list",
      enabled: true,
      where: "both",
      admins_only: false,
      action: "reply",
      reply_text: "🎂 Chocolate truffle 1 kg: Rs 850\n🍓 Strawberry 1 kg: Rs 750\n🍰 Pineapple 1 kg: Rs 650",
      media_url: "",
      steps: [],
    },
  ],
  help: { enabled: true, title: "📋 *Available commands*" },
  cancel_word: "cancel",
  timeout_minutes: 30,
  max_retries: 3,
  unknown_reply: { enabled: true, text: "🤔 I don't know that command. Send {{prefix}}help to see all commands." },
  admin_numbers: ["919800000009"],
}

const inviteConfig = {
  groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
  count_bot_adds: false,
  subtract_on_leave: true,
  leaderboard_command: "!invites",
  my_invites_command: "!myinvites",
  top_n: 10,
  leaderboard_title: "🏆 Top inviters — {{group}}",
  thank_inviter: { enabled: true, message: "🙌 Thanks {{inviter}} for adding {{added}} member(s)! Your total: {{total}}" },
  milestones: { enabled: true, counts: [5, 10, 25], message: "🎉 {{inviter}} has invited {{total}} members to {{group}}! 👏" },
  auto_post: { enabled: false, day: "sun", time: "20:00", timezone: "Asia/Kolkata" },
}

const scheduledConfig = {
  timezone: "Asia/Kolkata",
  gap_seconds: 5,
  items: [
    {
      id: "morning-offer",
      name: "Morning offer",
      enabled: true,
      message: "☀️ Good morning! Today's special ({{day}}, {{date}}): 10% off all pastries till noon.",
      numbers: ["919800000001", "919800000002"],
      groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
      schedule: { repeat: "daily", time: "09:00", date: "", days: [], day_of_month: 1 },
    },
  ],
}

const giveawayConfig = {
  timezone: "Asia/Kolkata",
  items: [
    {
      id: "xmas-cake",
      name: "Christmas cake giveaway",
      enabled: true,
      prize: "1 kg plum cake",
      groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
      keyword: "#join",
      start_at: "2026-12-15T10:00",
      end_at: "2026-12-20T21:00",
      winners_count: 2,
      min_invites: 0,
      require_reaction: false,
      reaction_emoji: "",
      ack: "react",
    },
  ],
}

const engagementConfig = {
  timezone: "Asia/Kolkata",
  items: [
    {
      id: "weekly-poll",
      type: "poll",
      name: "Flavour of the week",
      enabled: true,
      groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
      schedule: { repeat: "weekly", time: "18:00", date: "", days: ["fri"], day_of_month: 1 },
      question: "Which flavour should we bake this weekend?",
      options: ["Red velvet", "Black forest", "Butterscotch"],
      allow_multiple: false,
      close_after_hours: 24,
    },
  ],
}

const moderationConfig = {
  groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
  words: ["scam", "fraud"],
  match: "word",
  smart_match: true,
  action: "delete_and_warn",
  warning: "⚠️ {{mention}} your message was removed because it breaks the group rules.",
  exempt_admins: true,
  ai: { enabled: false, categories: ["hate", "violence", "threats"] },
}

const automodConfig = {
  groups: [{ id: GROUP_ID, name: "Pune Bakers Club" }],
  exempt_admins: true,
  whitelist: [],
  warning: "⚠️ {{mention}} {{reason}}",
  rules: {
    links: { enabled: true, action: "delete_and_warn", mode: "all", allow: ["sharmabakery.in"] },
    duplicate: { enabled: true, action: "delete", limit: 2, minutes: 10 },
    flood: { enabled: true, action: "delete_and_warn", max_messages: 5, seconds: 10 },
  },
}

const flowSteps = [
  {
    id: "start",
    message: "Hi! Are you ordering for 1) Pickup or 2) Delivery?",
    options: [
      { match: ["1", "pickup"], next_step: "pickup" },
      { match: ["2", "delivery"], next_step: "delivery" },
    ],
    fallback_step: "start",
  },
  { id: "pickup", message: "Great, pick up any time between 8am and 9pm at our MG Road shop.", options: [], fallback_step: null },
  { id: "delivery", message: "Please send your address and we will confirm the delivery time.", options: [], fallback_step: null },
]

const flow = {
  id: FLOW_ID,
  platform: "whatsapp",
  name: "Order type",
  description: "Asks whether the customer wants pickup or delivery",
  is_active: true,
  trigger_keywords: ["order", "buy"],
  steps: flowSteps,
  created_at: "2026-12-10T09:30:00.000Z",
  updated_at: "2026-12-12T14:05:00.000Z",
}

const cardNotFound = err(404, "not_found", "No automation card \"birthday_wishes\"", "key is not one of the 21 card keys.")
const flowNotFound = err(404, "not_found", `No flow with id ${FLOW_ID}`, "No flow has this id.")
const masterSettings = {
  id: "0f2b4d6e-8a1c-4e3f-b5d7-9c1e3a5b7d90",
  platform: "whatsapp",
  ai_enabled: true,
  conditional_enabled: true,
  ai_reply_delay_seconds: 30,
  created_at: "2026-11-02T08:00:00.000Z",
  updated_at: "2026-12-14T11:20:00.000Z",
}

const CARD_KEYS = [
  "prompt_based", "conditions_based", "faq", "command_based", "automod", "hate_speech_prevention", "auto_translation",
  "group_welcome", "invite_tracker", "giveaway", "quiz_poll_challenge", "lead_capture", "conversation_tags", "business_hours",
  "booking_requests", "support_tickets", "feedback_requests", "drip_campaigns", "re_engagement", "weekly_digest", "scheduled_actions",
]
const ON = new Set(["prompt_based", "conditions_based", "faq", "giveaway", "scheduled_actions"])

export const EXAMPLES: ExampleMap = {
  // ─── Cards ────────────────────────────────────────────────────────────────
  "GET /v1/automations": {
    responses: [{
      status: 200,
      when: "All 21 cards in catalog order, saved or not.",
      body: j([
        { key: "prompt_based", title: "Prompt based automation", category: "AI", status: "ready", channel: "web", enabled: true, updated_at: "2026-12-14T11:20:00.000Z" },
        { key: "auto_translation", title: "Auto Translation", category: "AI", status: "ready", channel: "web", enabled: false, updated_at: null },
      ]),
    }],
  },

  "GET /v1/automations/status": {
    responses: [{
      status: 200,
      when: "Always, when the server is up. model is null when no AI model is picked for replies.",
      body: j({
        worker: "online",
        whatsapp_ready: true,
        ai_configured: true,
        model: "claude-sonnet-4-5",
        automations: Object.fromEntries(CARD_KEYS.map((k) => [k, { enabled: ON.has(k), channel: "web" }])),
      }),
    }],
  },

  "GET /v1/automations/settings": {
    responses: [{ status: 200, when: "The saved switches, or the defaults (id null) when nothing was saved yet.", body: j(masterSettings) }],
  },

  "PUT /v1/automations/settings": {
    request: j({ ai_enabled: true, conditional_enabled: true, ai_reply_delay_seconds: 30 }),
    responses: [
      { status: 200, when: "Saved. Only the fields you sent change; the whole row comes back.", body: j(masterSettings) },
      bad("Give at least one of ai_enabled, conditional_enabled, ai_reply_delay_seconds", "The body has none of the three fields."),
      bad("ai_reply_delay_seconds must be a whole number from 0 to 3600", "The delay is not a whole number from 0 to 3600."),
      bad("ai_enabled must be true or false", "ai_enabled (or conditional_enabled) is not a boolean."),
    ],
  },

  "GET /v1/automations/:key": {
    params: { key: "prompt_based" },
    responses: [
      {
        status: 200,
        when: "The card with its config filled in with defaults. For conditions_based, config is { flows: [...] }.",
        body: j({ key: "prompt_based", title: "Prompt based automation", enabled: true, channel: "web", config: promptConfig, updated_at: "2026-12-14T11:20:00.000Z" }),
      },
      cardNotFound,
    ],
  },

  "PUT /v1/automations/:key": {
    params: { key: "prompt_based" },
    request: j({ config: promptConfig, enabled: true, channel: "web" }),
    responses: [
      { status: 200, when: "Checked and saved. Leaving enabled out keeps the card's current on/off.", body: j({ key: "prompt_based", enabled: true, channel: "web", message: "Prompt automation saved" }) },
      bad("config is required", "The body has no config."),
      bad("Add a business prompt before enabling the automation", "The config fails the card's checks (the message names the problem)."),
      bad("enabled must be true or false", "enabled is given but is not a boolean."),
      bad("channel must be \"web\"", "channel is given and is not \"web\"."),
      bad("Conditional flows are saved one by one: use /v1/flows (MCP: automation_save_flow). Switch the card with /v1/automations/conditions_based/enabled.", "key is conditions_based."),
      cardNotFound,
    ],
  },

  "POST /v1/automations/:key/enabled": {
    params: { key: "faq" },
    request: j({ enabled: true }),
    responses: [
      { status: 200, when: "The card is switched. Works for a card that was never saved.", body: j({ key: "faq", enabled: true, message: "FAQ enabled" }) },
      bad("enabled must be true or false", "enabled is missing or not a boolean."),
      bad("channel must be \"web\"", "channel is given and is not \"web\"."),
      cardNotFound,
    ],
  },

  // ─── AI builder ───────────────────────────────────────────────────────────
  "POST /v1/automations/ai-builder/generate": {
    request: j({ prompt: "When someone says order, ask if they want pickup or delivery. For pickup tell them our timings, for delivery ask for the address." }),
    responses: [
      {
        status: 200,
        when: "A draft flow. Nothing is saved: send it to POST /v1/flows to keep it.",
        body: j({
          proposal: { name: "Order type", trigger_keywords: ["order", "buy"], steps: flowSteps, summary: "Asks pickup or delivery, then gives timings or asks for the address." },
          usage: { input_tokens: 1840, output_tokens: 412, cost_usd: 0.0117 },
        }),
      },
      bad("Describe the flow in 3–2000 characters", "prompt is missing, shorter than 3 or longer than 2000 characters."),
      {
        status: 422,
        when: "The model could not produce a valid flow, or no AI model is connected.",
        body: j({ error: "generation_failed", message: "Connect an AI provider and pick a model on the AI page to use the AI builder", usage: { input_tokens: 0, output_tokens: 0, cost_usd: 0 } }),
      },
    ],
  },

  // ─── Previews ─────────────────────────────────────────────────────────────
  "POST /v1/automations/prompt-based/preview": {
    request: j({
      config: promptConfig,
      conversation: [
        { from: "customer", text: "Hi, do you have chocolate cake today?" },
        { from: "business", text: "Hi! Yes, we have chocolate truffle cake. 🎂" },
        { from: "customer", text: "How much for 1 kg?" },
      ],
      test_number: "919800000001",
    }),
    responses: [
      {
        status: 200,
        when: "The reply the AI would send. action is ai, handover, fallback, silent, excluded or outside_hours.",
        body: j({
          action: "ai",
          reply: "Our 1 kg chocolate truffle cake is Rs 850. 😊 Would you like to order one for pickup or delivery?",
          note: "AI reply. Live replies wait 30s first.",
          system_prompt: "You answer WhatsApp questions for Sharma Bakery in Pune. Be warm and brief. ...",
        }),
      },
      {
        status: 200,
        when: "The AI call failed (for example no AI model is connected): the fallback message and the error.",
        body: j({
          action: "ai",
          reply: "Sorry, I can only help with questions about our bakery.",
          note: "AI failed — fallback message sent.",
          system_prompt: "You answer WhatsApp questions for Sharma Bakery in Pune. Be warm and brief. ...",
          error: "Connect an AI provider and pick a model on the AI page to turn on AI replies",
        }),
      },
      bad("conversation must be a non-empty array", "conversation is missing or empty."),
      configNotObject,
    ],
  },

  "POST /v1/automations/faq/preview": {
    request: j({ config: faqConfig, session: null, input: { type: "text", text: "hi" }, test_number: "919800000001" }),
    responses: [
      {
        status: 200,
        when: "The FAQ's next step. Send the returned session with the next input to keep going.",
        body: j({
          handled: true,
          event: "welcome",
          outputs: [
            { type: "text", text: "Hi Rahul! 👋 Welcome to Sharma Bakery. How can we help you today?" },
            {
              type: "menu",
              title: "Choose a question 👇",
              items: [
                { label: "What are your timings?", kind: "question", nodeId: "q1" },
                { label: "Do you deliver?", kind: "question", nodeId: "q2" },
                { label: "👤 Talk to a human", kind: "human" },
                { label: "✅ That's all, thanks", kind: "end" },
              ],
              style: "poll",
            },
          ],
          session: {
            node_id: null,
            menu: [
              { label: "What are your timings?", kind: "question", nodeId: "q1" },
              { label: "Do you deliver?", kind: "question", nodeId: "q2" },
              { label: "👤 Talk to a human", kind: "human" },
              { label: "✅ That's all, thanks", kind: "end" },
            ],
            updated_at: 1765792800000,
          },
        }),
      },
      bad("input must be { type: 'text', text } or { type: 'vote', label }", "input is missing or has the wrong shape."),
      configNotObject,
    ],
  },

  "POST /v1/automations/commands/preview": {
    request: j({ config: commandsConfig, session: null, text: "/price", as_admin: false, in_group: false }),
    responses: [
      {
        status: 200,
        when: "What the bot would answer. notes and effects say what else would happen (saves, alerts, webhooks).",
        body: j({
          handled: true,
          event: "reply",
          outputs: [{ type: "text", text: "🎂 Chocolate truffle 1 kg: Rs 850\n🍓 Strawberry 1 kg: Rs 750\n🍰 Pineapple 1 kg: Rs 650" }],
          session: null,
          notes: [],
          effects: [],
        }),
      },
      bad("text is required", "text is missing or empty."),
      configNotObject,
    ],
  },

  "POST /v1/automations/invite-tracker/preview": {
    request: j({ config: inviteConfig }),
    responses: [
      {
        status: 200,
        when: "The card's messages filled with sample data. thank and milestone are null when switched off.",
        body: j({
          leaderboard: "🏆 Top inviters — Sample Group\n\n🥇 @919800000001 (Rahul) — *12*\n🥈 @919800000002 (Priya) — *9*\n🥉 @919800000003 (Aman) — *4*",
          my_invites: "@919800000002 you've added *9* member(s) — rank #2 of 3. 🙌",
          thank: "🙌 Thanks @919800000001 for adding 2 member(s)! Your total: 12",
          milestone: "🎉 @919800000001 has invited 5 members to Sample Group! 👏",
        }),
      },
      configNotObject,
    ],
  },

  "POST /v1/automations/scheduled-actions/preview": {
    request: j({ config: scheduledConfig }),
    responses: [
      {
        status: 200,
        when: "Next three run times per message, the message as it would read, and the last run. warning appears when a message cannot go out.",
        body: j({
          timezone: "Asia/Kolkata",
          items: [{
            id: "morning-offer",
            recipients: 3,
            next_runs: ["2026-12-16T03:30:00.000Z", "2026-12-17T03:30:00.000Z", "2026-12-18T03:30:00.000Z"],
            rendered: "☀️ Good morning! Today's special (Wednesday, 16-12-2026): 10% off all pastries till noon.",
            last_run: { slot: "2026-12-15", at: 1765769405000, sent: 3, failed: 0, status: "done" },
          }],
        }),
      },
      configNotObject,
    ],
  },

  "POST /v1/automations/giveaway/preview": {
    request: j({ config: giveawayConfig }),
    responses: [
      {
        status: 200,
        when: "Each giveaway's status (draft, scheduled, running, drawing, ended), entries, winners and messages.",
        body: j({
          items: [{
            id: "xmas-cake",
            status: "running",
            starts_at: "2026-12-15T04:30:00.000Z",
            ends_at: "2026-12-20T15:30:00.000Z",
            entries: [
              { id: "919800000002@c.us", name: "Priya Sharma", at: 1765795500000, eligible: true },
              { id: "919800000001@c.us", name: "Rahul Verma", at: 1765794300000, eligible: true },
            ],
            winners: [],
            messages: {
              start: "🎁 *GIVEAWAY TIME!*\n\nPrize: *1 kg plum cake*\nSend *#join* in this group to enter.\n🏆 2 winner(s) · ends 20 Dec, 09:00 pm\n\nGood luck! 🍀",
              winners: "🎉 *Giveaway over!*\n\nPrize: *1 kg plum cake*\nWinner(s): @919800000001, @919800000002\n\nCongratulations! 🥳 Thanks to all 42 participants.",
              winner_dm: "🎉 Congratulations! You won *1 kg plum cake* in Pune Bakers Club. We'll contact you soon with the details.",
            },
          }],
        }),
      },
      configNotObject,
    ],
  },

  "POST /v1/automations/engagement/preview": {
    request: j({ config: engagementConfig, channel: "web" }),
    responses: [
      {
        status: 200,
        when: "Next run times, a sample post and the current boards (up to 5 groups) per activity.",
        body: j({
          channel: "web",
          items: [{
            id: "weekly-poll",
            next_runs: ["2026-12-18T12:30:00.000Z", "2026-12-25T12:30:00.000Z", "2027-01-01T12:30:00.000Z"],
            sample: "[Poll] Which flavour should we bake this weekend?\n○ Red velvet\n○ Black forest\n○ Butterscotch",
            boards: [{
              group_id: GROUP_ID,
              group_name: "Pune Bakers Club",
              title: "Last poll (closed)",
              rows: [
                { id: "0", name: "Red velvet", value: 14 },
                { id: "1", name: "Black forest", value: 9 },
                { id: "2", name: "Butterscotch", value: 5 },
              ],
            }],
          }],
        }),
      },
      configNotObject,
    ],
  },

  // ─── Moderation ───────────────────────────────────────────────────────────
  "POST /v1/automations/moderation/test": {
    request: j({ config: moderationConfig, text: "This offer is a total scam, don't buy" }),
    responses: [
      {
        status: 200,
        when: "Whether the text would be removed and why. ai is filled only when AI detection ran (no blocked word matched).",
        body: j({ flagged: true, words: ["scam"], ai: null, ai_status: "off", action: "delete_and_warn" }),
      },
      bad("text is required", "text is missing or empty."),
      configNotObject,
    ],
  },

  "POST /v1/automations/moderation/status": {
    request: j({ config: moderationConfig }),
    responses: [
      {
        status: 200,
        when: "Admin status per group. bot_is_admin is null when WhatsApp is not connected or the group could not be read.",
        body: j({ groups: [{ id: GROUP_ID, name: "Pune Bakers Club", bot_is_admin: true }], ai_available: true, whatsapp_ready: true }),
      },
      configNotObject,
    ],
  },

  "POST /v1/automations/automod/test": {
    request: j({ config: automodConfig, text: "Big sale here https://deals-hub.example/offer", type: "chat", forwarded: false, frequent: false, times: 1 }),
    responses: [
      {
        status: 200,
        when: "The first rule broken (or violation null) and after how many repeats of the message.",
        body: j({
          violation: { rule: "links", action: "delete_and_warn", reason: "links are not allowed in this group.", detail: "link: https://deals-hub.example/offer" },
          sent: 1,
        }),
      },
      bad("text or a media type is required", "No text and type is missing or chat."),
      configNotObject,
    ],
  },

  "POST /v1/automations/automod/status": {
    request: j({ config: automodConfig }),
    responses: [
      {
        status: 200,
        when: "Admin status per selected group. bot_is_admin is null when WhatsApp is not connected or the group could not be read.",
        body: j({ groups: [{ id: GROUP_ID, name: "Pune Bakers Club", bot_is_admin: false }], whatsapp_ready: true }),
      },
      configNotObject,
    ],
  },

  // ─── Sends now ────────────────────────────────────────────────────────────
  "POST /v1/automations/scheduled-actions/send-now": {
    request: j({ item_id: "morning-offer" }),
    responses: [
      {
        status: 200,
        when: "Sent to every recipient in turn. Opted-out numbers are skipped and listed in errors.",
        body: j({ sent: 2, failed: 1, errors: ["919800000002@c.us: opted out, not sent"] }),
      },
      bad("item_id is required", "item_id is missing."),
      bad("Scheduled item not found", "No scheduled message in the config has this id."),
      bad("No valid recipients", "The message has no numbers or groups."),
      configNotObject,
      notConnected,
    ],
  },

  "POST /v1/automations/engagement/post-now": {
    request: j({ id: "weekly-poll", channel: "web" }),
    responses: [
      { status: 200, when: "Posted; posted is the number of groups it went to.", body: j({ posted: 1 }) },
      bad("id is required", "id is missing."),
      bad("Activity not found", "No activity in the config has this id."),
      bad("Nothing to post — check the challenges / questions / options", "The activity has nothing it can post."),
      configNotObject,
      notConnected,
    ],
  },

  "POST /v1/automations/giveaway/end-now": {
    request: j({ id: "xmas-cake" }),
    responses: [
      {
        status: 200,
        when: "Winners drawn, announced in the groups and sent a DM. drawn_at is in milliseconds.",
        body: j({
          start_announced: true,
          start_messages: { [GROUP_ID]: "true_120363041234567890@g.us_3EB0C4F1A2B3C4D5E6F7" },
          drawn_at: 1766244600000,
          winners: [
            { id: "919800000002@c.us", name: "Priya Sharma" },
            { id: "919800000001@c.us", name: "Rahul Verma" },
          ],
        }),
      },
      bad("id is required", "id is missing."),
      bad("Giveaway not found", "No giveaway in the config has this id."),
      bad("This giveaway is already drawn — use Reroll to pick another winner", "The giveaway was drawn before."),
      configNotObject,
      notConnected,
    ],
  },

  "POST /v1/automations/giveaway/reroll": {
    request: j({ id: "xmas-cake" }),
    responses: [
      { status: 200, when: "One more winner, announced in the groups.", body: j({ id: "919800000003@c.us", name: "Aman Gupta" }) },
      bad("id is required", "id is missing."),
      bad("Giveaway not found", "No giveaway in the config has this id."),
      bad("Draw the giveaway first", "The giveaway has not been drawn yet."),
      bad("No other eligible entries left to pick from", "Every eligible entrant has already won."),
      configNotObject,
      notConnected,
    ],
  },

  // ─── Invite tracker ───────────────────────────────────────────────────────
  "GET /v1/automations/invite-tracker/leaderboard": {
    responses: [{
      status: 200,
      when: "Counts per group. group_name is the group id when WhatsApp is not connected.",
      body: j({
        groups: [
          {
            group_id: GROUP_ID,
            group_name: "Pune Bakers Club",
            total: 21,
            rows: [
              { id: "919800000001@c.us", name: "Rahul Verma", count: 12 },
              { id: "919800000002@c.us", name: "Priya Sharma", count: 9 },
            ],
          },
          { group_id: GROUP_ID_2, group_name: "Sharma Bakery Offers", total: 0, rows: [] },
        ],
      }),
    }],
  },

  "POST /v1/automations/invite-tracker/reset": {
    request: j({ group_id: GROUP_ID }),
    responses: [
      { status: 200, when: "The group's invite counts are deleted.", body: j({ success: true, group_id: GROUP_ID }) },
      bad("group_id must be a WhatsApp group id (ends with @g.us)", "group_id is missing or is not a group id."),
    ],
  },

  // ─── Lists ────────────────────────────────────────────────────────────────
  "GET /v1/automations/commands/submissions": {
    query: "limit=50",
    responses: [
      {
        status: 200,
        when: "Newest first. limit defaults to 200, up to 1000.",
        body: j({
          submissions: [{
            id: "9a7c5e3b-1d2f-4b6a-8c0e-2f4d6b8a0c1e",
            ref: "K7M2QX",
            source: "order",
            chat_id: "919800000001@c.us",
            contact_id: "919800000001@c.us",
            contact_name: "Rahul Verma",
            data: { flavour: "Chocolate truffle", size: "1 kg", pickup_date: "20-12-2026", order_id: "K7M2QX" },
            created_at: "2026-12-14T16:42:00.000Z",
          }],
        }),
      },
      bad("limit must be a whole number from 1 to 1000", "limit is not a whole number from 1 to 1000."),
    ],
  },

  "GET /v1/automations/faq/unanswered": {
    query: "limit=10",
    responses: [
      {
        status: 200,
        when: "Most asked first, from the last 300 unmatched messages. limit defaults to 10, up to 500.",
        body: j([
          { question: "do you make eggless cakes", count: 7, lastAskedAt: "2026-12-14T18:05:00.000Z" },
          { question: "can i pay by upi", count: 3, lastAskedAt: "2026-12-13T10:12:00.000Z" },
        ]),
      },
      bad("limit must be a whole number from 1 to 500", "limit is not a whole number from 1 to 500."),
    ],
  },

  "GET /v1/automations/drip/enrollments": {
    query: "status=active&limit=20",
    responses: [
      {
        status: 200,
        when: "Most recently enrolled first. limit defaults to 50, up to 500.",
        body: j([
          {
            id: ENROLLMENT_ID,
            chat_id: "919800000001@c.us",
            contact_name: "Rahul Verma",
            current_step: 1,
            next_send_at: "2026-12-16T04:30:00.000Z",
            status: "active",
            enrolled_at: "2026-12-13T09:00:00.000Z",
            updated_at: "2026-12-14T04:30:00.000Z",
          },
        ]),
      },
      bad("status must be one of: active, completed, stopped", "status is not a known value."),
      bad("limit must be a whole number from 1 to 500", "limit is not a whole number from 1 to 500."),
    ],
  },

  "POST /v1/automations/drip/enrollments/:id/stop": {
    params: { id: ENROLLMENT_ID },
    responses: [
      { status: 200, when: "The enrollment is stopped; no more drip messages go to this contact.", body: j({ id: ENROLLMENT_ID, status: "stopped" }) },
      err(404, "not_found", `No drip enrollment with id ${ENROLLMENT_ID}`, "No enrollment has this id."),
    ],
  },

  // ─── Conditional flows ────────────────────────────────────────────────────
  "GET /v1/flows": {
    responses: [{ status: 200, when: "Newest first.", body: j([flow]) }],
  },

  "GET /v1/flows/:id": {
    params: { id: FLOW_ID },
    responses: [{ status: 200, when: "The flow.", body: j(flow) }, flowNotFound],
  },

  "POST /v1/flows": {
    request: j({ name: "Order type", description: "Asks whether the customer wants pickup or delivery", is_active: true, trigger_keywords: ["order", "buy"], steps: flowSteps }),
    responses: [
      { status: 201, when: "Created. Left-out fields default to active, no keywords and no steps.", body: j({ ...flow, updated_at: flow.created_at }) },
      bad("name is required", "name is missing or empty."),
      bad("step id \"start\" is used twice", "A field fails its check, e.g. two steps share an id (the message names the problem)."),
    ],
  },

  "PATCH /v1/flows/:id": {
    params: { id: FLOW_ID },
    request: j({ is_active: false, trigger_keywords: ["order", "buy", "cake"] }),
    responses: [
      { status: 200, when: "Only the fields you sent change; the whole flow comes back.", body: j({ ...flow, is_active: false, trigger_keywords: ["order", "buy", "cake"], updated_at: "2026-12-15T10:00:00.000Z" }) },
      bad("Nothing to change: give name, description, is_active, trigger_keywords or steps", "The body has none of the editable fields."),
      bad("is_active must be true or false", "A field fails its check (the message names the problem)."),
      flowNotFound,
    ],
  },

  "DELETE /v1/flows/:id": {
    params: { id: FLOW_ID },
    responses: [
      { status: 200, when: "Deleted. Cannot be undone.", body: j({ id: FLOW_ID, deleted: true }) },
      flowNotFound,
    ],
  },
}
