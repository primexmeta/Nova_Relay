// Every feature that calls an AI model, and the role it uses unless the owner picks a model for it on the AI page.
// Safe to import in the browser: no secrets, no SDKs.

export type Role = "main" | "fast"

export const ROLES: { key: Role; title: string; uses: string }[] = [
    { key: "main", title: "Main model", uses: "Used where quality matters most: replies to customers and group moderation." },
    { key: "fast", title: "Fast model", uses: "Used for the many small background jobs, so a cheaper model keeps costs down." },
]

export const AI_FEATURES = [
    { key: "ai_reply", label: "AI replies", role: "main" },
    { key: "moderation", label: "Group moderation", role: "main" },
    { key: "assistant", label: "AI assistant", role: "main" },
    { key: "summary", label: "Chat summaries", role: "fast" },
    { key: "lead_capture", label: "Lead capture", role: "fast" },
    { key: "booking_requests", label: "Booking requests", role: "fast" },
    { key: "support_tickets", label: "Support tickets", role: "fast" },
    { key: "conversation_tags", label: "Conversation tags", role: "fast" },
    { key: "auto_translation", label: "Auto translation", role: "fast" },
    { key: "ai_builder", label: "AI flow builder", role: "fast" },
] as const satisfies readonly { key: string; label: string; role: Role }[]

export type AiFeature = (typeof AI_FEATURES)[number]["key"]
export type Slot = Role | AiFeature

export const SLOTS: readonly string[] = ["main", "fast", ...AI_FEATURES.map((f) => f.key)]
export const roleOf = (feature: AiFeature): Role => AI_FEATURES.find((f) => f.key === feature)!.role
