// Mirror of server/automations/prompt-based/config.ts — the JSON stored in
// automations.config for key 'prompt_based'. The worker re-normalises it, so this
// file only needs to produce the right shape for the form.

export type Tone = "friendly" | "professional" | "salesy" | "formal"
export type ResponseLength = "short" | "medium" | "detailed"

export type PromptAutomationConfig = {
    business_name: string
    business_type: string
    system_prompt: string
    knowledge_base: string
    tone: Tone
    response_length: ResponseLength
    language: string
    use_emojis: boolean
    allowed_topics: string[]
    restricted_topics: string[]
    fallback_mode: "reply" | "silent"
    fallback_message: string
    reply_delay_seconds: number
    active_hours: { enabled: boolean; timezone: string; days: string[]; start: string; end: string }
    excluded_numbers: string[]
    handover: { enabled: boolean; keywords: string[]; message: string; pause_hours: number }
    /** after a person replies in a chat (dashboard, phone, API, MCP) every bot waits this long there; 0 = never */
    human_reply_pause_hours: number
}

export const DEFAULT_PROMPT_CONFIG: PromptAutomationConfig = {
    business_name: "",
    business_type: "",
    system_prompt: "",
    knowledge_base: "",
    tone: "friendly",
    response_length: "medium",
    language: "auto",
    use_emojis: true,
    allowed_topics: [],
    restricted_topics: [],
    fallback_mode: "reply",
    fallback_message: "Sorry, I can only help with questions about our business.",
    reply_delay_seconds: 30,
    active_hours: { enabled: false, timezone: "Asia/Kolkata", days: ["mon", "tue", "wed", "thu", "fri", "sat"], start: "10:00", end: "19:00" },
    excluded_numbers: [],
    handover: {
        enabled: true,
        keywords: ["human", "agent", "talk to person"],
        message: "Sure! A team member will reply to you shortly. 🙏",
        pause_hours: 12,
    },
    human_reply_pause_hours: 12,
}

/** Merge a stored (possibly partial / old) config over the defaults for the form. */
export function withPromptDefaults(raw: unknown): PromptAutomationConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<PromptAutomationConfig>
    return {
        ...DEFAULT_PROMPT_CONFIG,
        ...r,
        active_hours: { ...DEFAULT_PROMPT_CONFIG.active_hours, ...(r.active_hours ?? {}) },
        handover: { ...DEFAULT_PROMPT_CONFIG.handover, ...(r.handover ?? {}) },
    }
}

export type PreviewTurn = { from: "customer" | "business"; text: string }

/** Response of the worker's POST /v1/automations/prompt-based/preview */
export type PreviewResult = {
    action: "ai" | "handover" | "fallback" | "silent" | "paused" | "excluded" | "outside_hours"
    reply: string | null
    note: string
    system_prompt?: string
    error?: string
}

export type WorkerStatus = {
    worker: "online" | "offline"
    whatsapp_ready?: boolean
    ai_configured?: boolean
    model?: string
    error?: string
}

/** Ready-made starting prompts so users don't face an empty box. */
export const PROMPT_TEMPLATES: Array<{ label: string; business_type: string; system_prompt: string; knowledge_base: string }> = [
    {
        label: "Retail shop",
        business_type: "retail store",
        system_prompt:
            "You are the WhatsApp assistant for our shop. Help customers find products, check prices and availability, and explain how to order or visit. Be warm and quick. If something is not in the knowledge below, say you will check with the team.",
        knowledge_base: "Address: <your address>\nTimings: 10am–9pm, all days\nDelivery: free above ₹999 within the city\nPayment: UPI, cash, cards\n\nProducts & prices:\n- <product> — ₹<price>",
    },
    {
        label: "Restaurant / café",
        business_type: "restaurant",
        system_prompt:
            "You handle WhatsApp for our restaurant. Share the menu and prices, take table booking requests (ask name, date, time, number of people) and answer delivery questions. Keep replies short and friendly.",
        knowledge_base: "Timings: 12pm–11pm\nHome delivery: 5 km radius, 30–40 min\n\nMenu:\n- <dish> — ₹<price>",
    },
    {
        label: "Clinic / salon (appointments)",
        business_type: "appointment-based service",
        system_prompt:
            "You manage appointment enquiries on WhatsApp. Explain services and prices, and collect name, preferred date and time for a booking. Never give medical advice — suggest visiting instead.",
        knowledge_base: "Timings: Mon–Sat 10am–7pm\n\nServices:\n- <service> — ₹<price>, <duration>",
    },
    {
        label: "Coaching / courses",
        business_type: "education",
        system_prompt:
            "You answer WhatsApp enquiries for our institute. Explain courses, fees, batch timings and how to enroll. Encourage a free demo class when the student seems interested.",
        knowledge_base: "Courses:\n- <course> — ₹<fee>, <duration>, batches: <timings>\nDemo class: free, every Saturday",
    },
]
