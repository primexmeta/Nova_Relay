// Cards shown on /whatsapp/automation. UI metadata only — the logic for each
// automation lives in apps/worker. `key` matches automations.key in the DB.

export type AutomationStatus = "ready" | "coming_soon"
export type AutomationTier = "free" | "pro"
/** which WhatsApp connection runs a card: the QR-linked number (web) or the Meta Cloud API */
export type AutomationChannel = "web" | "meta"
export const CHANNEL_LABEL: Record<AutomationChannel, string> = { web: "WhatsApp Web", meta: "Meta API" }

export type AutomationCatalogItem = {
    key: string
    title: string
    description: string
    category: "AI" | "Replies" | "Groups" | "Engagement"
    tier: AutomationTier
    status: AutomationStatus
    /** shown on the coming-soon page so users know what to expect */
    features: string[]
    /** channels this card can run on; group-only cards are web only */
    channels: AutomationChannel[]
}

export const AUTOMATION_CATALOG: AutomationCatalogItem[] = [
    {
        key: "prompt_based",
        title: "Prompt based automation",
        description: "Describe your business once — AI answers every customer on WhatsApp in your voice.",
        category: "AI",
        tier: "pro",
        status: "ready",
        features: ["Business prompt & knowledge base", "Tone, length, language", "Restricted topics & fallback", "Human handover", "Active hours", "Live preview"],
        channels: ["web", "meta"],
    },
    {
        key: "conditions_based",
        title: "Conditions based automation",
        description: "Keyword-triggered conversation flows that branch on the customer's reply, step by step.",
        category: "Replies",
        tier: "free",
        status: "ready",
        features: ["Keyword triggers per flow", "Multi-step flows", "Branching on each reply", "Any number of flows"],
        channels: ["web", "meta"],
    },
    {
        key: "faq",
        title: "FAQ",
        description: "Customers tap a question from a menu and get the answer instantly — with follow-up questions.",
        category: "Replies",
        tier: "free",
        status: "ready",
        features: ["Tap-to-choose menu (poll)", "Follow-up questions tree", "Main menu / human / end options", "Live preview"],
        channels: ["web", "meta"],
    },
    {
        key: "command_based",
        title: "Command based automation",
        description: "Create commands like /order, /info, /start — each runs the automation you choose.",
        category: "Replies",
        tier: "free",
        status: "ready",
        features: ["Unlimited commands + aliases", "Reply, step flow, FAQ or AI", "Questions, conditions, save & alerts", "Submissions list + CSV", "Live preview"],
        channels: ["web", "meta"],
    },
    {
        key: "automod",
        title: "Automod in groups",
        description: "Keep groups clean — block links, spam, flooding and unwanted media automatically.",
        category: "Groups",
        tier: "free",
        status: "ready",
        features: ["Link blocking with allow-list", "Flood & repeated-message limits", "Forward / media / caps / emoji rules", "Per-rule action + strikes", "Admins & whitelist exempt", "Admin alerts"],
        channels: ["web"],
    },
    {
        key: "hate_speech_prevention",
        title: "AI Hate Speech & Violence Prevention",
        description: "Delete group messages with blocked words — plus optional AI detection of hate, threats and abuse.",
        category: "Groups",
        tier: "pro",
        status: "ready",
        features: ["Blocked words list", "Smart matching (b@d, b.a.d)", "Delete / warn / strikes / remove", "Admin alerts", "Optional AI detection"],
        channels: ["web"],
    },
    {
        key: "auto_translation",
        title: "Auto Translation",
        description: "Translate messages so every member understands each other.",
        category: "AI",
        tier: "pro",
        status: "ready",
        features: ["Target language", "Groups and DMs", "Skip messages already in target language"],
        channels: ["web", "meta"],
    },
    {
        key: "group_welcome",
        title: "Group welcome",
        description: "Greets whoever just joined a group — link or added, doesn't matter. Different from Invite Tracker, which thanks whoever invited them.",
        category: "Groups",
        tier: "free",
        status: "ready",
        features: ["Per-group or every group", "@mentions the new member", "Excluded numbers (e.g. staff/bots)"],
        channels: ["web"],
    },
    {
        key: "invite_tracker",
        title: "Invite Tracker",
        description: "Count who adds the most members to your groups — leaderboard, milestones and weekly posts.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Per-inviter counts", "!invites / !myinvites commands", "Thank-you & milestone messages", "Weekly leaderboard post"],
        channels: ["web"],
    },
    {
        key: "giveaway",
        title: "Giveaway automation",
        description: "Run group giveaways — members send a keyword to enter, winners are picked fairly and announced.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Keyword entry with ✅ reaction", "Start/end time", "Fair random winners", "Invite requirement", "Reroll"],
        channels: ["web"],
    },
    {
        key: "quiz_poll_challenge",
        title: "Quiz, Poll & Daily Challenge",
        description: "Keep groups active with scheduled quizzes, polls and daily challenges — with streaks and leaderboards.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Daily challenge + streaks", "Quizzes with points", "Polls with results", "Leaderboard commands"],
        channels: ["web", "meta"],
    },
    {
        key: "lead_capture",
        title: "Lead capture",
        description: "Watches conversations and quietly builds a lead list — name, email, company, need — no replies sent.",
        category: "AI",
        tier: "pro",
        status: "ready",
        features: ["Runs silently alongside any other automation", "Name, email, company, need", "Keyword or every-message trigger", "Business context for better extraction", "Leads list with status"],
        channels: ["web", "meta"],
    },
    {
        key: "conversation_tags",
        title: "Sentiment & intent tagging",
        description: "Tags every conversation as it happens — positive/negative, sales/support/complaint — so you can filter and spot trouble early.",
        category: "AI",
        tier: "pro",
        status: "ready",
        features: ["Runs silently alongside any other automation", "Sentiment: positive / neutral / negative", "Intent: sales / support / complaint / other", "Tagged conversations list"],
        channels: ["web", "meta"],
    },
    {
        key: "business_hours",
        title: "Business hours",
        description: "Outside your set hours, send an away message instead of letting AI, FAQ or commands answer.",
        category: "Replies",
        tier: "free",
        status: "ready",
        features: ["Hours per day of the week, any timezone", "Custom away message with {{hours}}", "Cooldown so the same chat isn't spammed", "Blocks AI/FAQ/commands while closed"],
        channels: ["web", "meta"],
    },
    {
        key: "booking_requests",
        title: "Booking requests",
        description: "Collects appointment/demo requests into a list — asks for date and time if they're not mentioned, confirms once both are known.",
        category: "Replies",
        tier: "pro",
        status: "ready",
        features: ["Keyword or every-message trigger", "Asks for date/time only if missing", "Confirmation message with {{date}}/{{time}}/{{name}}", "Booking list with status"],
        channels: ["web", "meta"],
    },
    {
        key: "support_tickets",
        title: "Support tickets",
        description: "Spots complaints and problems, asks for detail if the first message is too vague, and logs a ticket with a reference the customer can quote.",
        category: "Replies",
        tier: "pro",
        status: "ready",
        features: ["Keyword or every-message trigger", "Asks for more detail if vague", "Short ticket reference (e.g. T-K3Q7F)", "Ticket list with status"],
        channels: ["web", "meta"],
    },
    {
        key: "feedback_requests",
        title: "Feedback requests",
        description: "Automatically asks for a 1–5 rating once a support ticket is resolved — no keyword needed, it watches ticket status for you.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Fires automatically after a ticket resolves", "Configurable delay", "Reads back a 1–5 rating + comment", "Feedback list with average rating"],
        channels: ["web", "meta"],
    },
    {
        key: "drip_campaigns",
        title: "Drip campaigns",
        description: "Enrolls a contact once (on a trigger) and nurtures them with a timed message sequence — a follow-up 24h later, another at 72h, and so on.",
        category: "Engagement",
        tier: "pro",
        status: "ready",
        features: ["Keyword or every-message trigger", "Any number of timed steps", "One-time enrollment, never re-enrolls", "Live enrollments list"],
        channels: ["web", "meta"],
    },
    {
        key: "re_engagement",
        title: "Re-engagement (win-back)",
        description: "Finds contacts who've gone quiet and sends each one a single check-in message — never twice in the cooldown window.",
        category: "Engagement",
        tier: "pro",
        status: "ready",
        features: ["Dormant-after-N-days detection", "One message per contact, then a cooldown", "Runs on its own, once a day", "Excluded numbers"],
        channels: ["web", "meta"],
    },
    {
        key: "weekly_digest",
        title: "Weekly digest",
        description: "One scheduled message to you or your team, summarizing the week's leads, bookings, tickets and sentiment.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Leads, bookings, tickets, sentiment", "One recipient, weekly schedule", "Timezone aware", "Pick which sections to include"],
        channels: ["web", "meta"],
    },
    {
        key: "scheduled_actions",
        title: "Scheduled actions",
        description: "Send messages to contacts or groups at a set time — once, daily, weekly or monthly.",
        category: "Engagement",
        tier: "free",
        status: "ready",
        features: ["Once / daily / weekly / monthly", "Contacts and groups", "Timezone aware", "Send now to test"],
        channels: ["web"],
    },
]

export const getCatalogItem = (key: string) => AUTOMATION_CATALOG.find(a => a.key === key)
export const supportsChannel = (key: string, channel: AutomationChannel) => !!getCatalogItem(key)?.channels.includes(channel)
