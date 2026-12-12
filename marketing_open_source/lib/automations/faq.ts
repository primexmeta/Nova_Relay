// Mirror of apps/worker/src/automations/faq/config.ts + the preview types the worker
// returns. The worker re-normalises the config, so this only shapes the form.

export type FaqNode = {
    id: string
    question: string
    answer: string
    children: FaqNode[]
}

export type FaqConfig = {
    trigger: "any" | "keywords"
    trigger_keywords: string[]
    welcome_message: string
    menu_title: string
    menu_style: "poll" | "numbered"
    questions: FaqNode[]
    quote_question: boolean
    follow_up_message: string
    no_match_message: string
    main_menu_option: { enabled: boolean; label: string }
    human_option: { enabled: boolean; label: string; message: string; pause_hours: number }
    end_option: { enabled: boolean; label: string; message: string }
    session_timeout_minutes: number
    excluded_numbers: string[]
}

export const MAX_QUESTIONS_PER_MENU = 9
export const MAX_LABEL_LENGTH = 100
export const MAX_DEPTH = 4

export const DEFAULT_FAQ_CONFIG: FaqConfig = {
    trigger: "any",
    trigger_keywords: ["hi", "hello", "menu", "help"],
    welcome_message: "Hi {{name}}! 👋 Welcome. How can we help you today?",
    menu_title: "Choose a question 👇",
    menu_style: "poll",
    questions: [
        { id: "q1", question: "What are your timings?", answer: "We are open Mon–Sat, 10am to 7pm.", children: [] },
        { id: "q2", question: "Where are you located?", answer: "You can find us at <your address>.", children: [] },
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

export function withFaqDefaults(raw: unknown): FaqConfig {
    const r = (raw && typeof raw === "object" ? raw : {}) as Partial<FaqConfig>
    return {
        ...DEFAULT_FAQ_CONFIG,
        ...r,
        questions: Array.isArray(r.questions) ? r.questions : DEFAULT_FAQ_CONFIG.questions,
        main_menu_option: { ...DEFAULT_FAQ_CONFIG.main_menu_option, ...(r.main_menu_option ?? {}) },
        human_option: { ...DEFAULT_FAQ_CONFIG.human_option, ...(r.human_option ?? {}) },
        end_option: { ...DEFAULT_FAQ_CONFIG.end_option, ...(r.end_option ?? {}) },
    }
}

export const newNodeId = () => Math.random().toString(36).slice(2, 10)

export const countQuestions = (nodes: FaqNode[]): number =>
    nodes.reduce((n, q) => n + 1 + countQuestions(q.children), 0)

// ─── preview (worker POST /v1/automations/faq/preview) ───────────────────────

export type FaqMenuItem = { label: string; kind: "question" | "main" | "human" | "end"; nodeId?: string }
export type FaqSession = { node_id: string | null; menu: FaqMenuItem[]; poll_id?: string; updated_at: number }
export type FaqOutput =
    | { type: "text"; text: string }
    | { type: "menu"; title: string; items: FaqMenuItem[]; style: "poll" | "numbered" }
export type FaqInput = { type: "text"; text: string } | { type: "vote"; label: string }

export type FaqPreviewResult = {
    handled: boolean
    event: "welcome" | "answer" | "main_menu" | "human" | "end" | "no_match" | "ignored"
    outputs: FaqOutput[]
    session: FaqSession | null
    pause_hours?: number
    question?: string
    note?: string
}
