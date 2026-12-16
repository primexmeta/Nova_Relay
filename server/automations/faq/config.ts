// Config contract for the "FAQ" card (automations.key = 'faq').
// apps/web keeps a matching type in apps/web/lib/automations/faq.ts.
//
// The questions form a tree: the root list is the first menu; each question's
// `children` become the menu sent after its answer (or the main menu if empty).

export interface FaqNode {
    id: string;
    question: string;
    answer: string;
    children: FaqNode[];
}

export interface FaqConfig {
    /** "any" = every new DM starts the FAQ; "keywords" = only messages matching trigger_keywords */
    trigger: "any" | "keywords";
    trigger_keywords: string[];
    welcome_message: string;
    menu_title: string;
    /** "poll" = tap to choose (typing a number also works); "numbered" = plain text menu */
    menu_style: "poll" | "numbered";
    questions: FaqNode[];
    /** prefix the answer with the chosen question, so poll taps show up in the chat */
    quote_question: boolean;
    follow_up_message: string;
    no_match_message: string;
    main_menu_option: { enabled: boolean; label: string };
    human_option: { enabled: boolean; label: string; message: string; pause_hours: number };
    end_option: { enabled: boolean; label: string; message: string };
    /** after this much silence the next message starts again from the welcome */
    session_timeout_minutes: number;
    excluded_numbers: string[];
}

/** WhatsApp polls allow 12 options; keep room for main-menu / human / end. */
export const MAX_QUESTIONS_PER_MENU = 9;
export const MAX_LABEL_LENGTH = 100;
export const MAX_DEPTH = 4;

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
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
const list = (v: unknown, d: string[]) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : d;
const label = (v: unknown, d: string) => str(v, d).trim().slice(0, MAX_LABEL_LENGTH) || d;

const normalizeNodes = (raw: unknown, depth: number, seen: Set<string>): FaqNode[] => {
    if (!Array.isArray(raw) || depth > MAX_DEPTH) return [];
    const out: FaqNode[] = [];
    for (const item of raw) {
        const n = obj(item);
        const question = str(n.question, "").trim().slice(0, MAX_LABEL_LENGTH);
        if (!question) continue;
        let id = str(n.id, "").trim() || `n${seen.size + 1}`;
        while (seen.has(id)) id = `${id}_`;
        seen.add(id);
        out.push({ id, question, answer: str(n.answer, ""), children: normalizeNodes(n.children, depth + 1, seen) });
        if (out.length >= MAX_QUESTIONS_PER_MENU) break;
    }
    return out;
};

export const normalizeFaqConfig = (raw: unknown): FaqConfig => {
    const r = obj(raw);
    const d = DEFAULT_FAQ_CONFIG;
    const main = obj(r.main_menu_option);
    const human = obj(r.human_option);
    const end = obj(r.end_option);
    return {
        trigger: r.trigger === "keywords" ? "keywords" : "any",
        trigger_keywords: list(r.trigger_keywords, d.trigger_keywords),
        welcome_message: str(r.welcome_message, d.welcome_message),
        menu_title: label(r.menu_title, d.menu_title),
        menu_style: r.menu_style === "numbered" ? "numbered" : "poll",
        questions: Array.isArray(r.questions) ? normalizeNodes(r.questions, 1, new Set()) : d.questions,
        quote_question: bool(r.quote_question, d.quote_question),
        follow_up_message: str(r.follow_up_message, d.follow_up_message),
        no_match_message: str(r.no_match_message, d.no_match_message),
        main_menu_option: { enabled: bool(main.enabled, d.main_menu_option.enabled), label: label(main.label, d.main_menu_option.label) },
        human_option: {
            enabled: bool(human.enabled, d.human_option.enabled),
            label: label(human.label, d.human_option.label),
            message: str(human.message, d.human_option.message),
            pause_hours: num(human.pause_hours, d.human_option.pause_hours, 0, 720),
        },
        end_option: {
            enabled: bool(end.enabled, d.end_option.enabled),
            label: label(end.label, d.end_option.label),
            message: str(end.message, d.end_option.message),
        },
        session_timeout_minutes: num(r.session_timeout_minutes, d.session_timeout_minutes, 1, 1440),
        excluded_numbers: list(r.excluded_numbers, d.excluded_numbers),
    };
};
