// Config contract for the "Prompt based automation" card.
// apps/web stores this JSON in automations.config (key = 'prompt_based') and keeps
// a matching type in apps/web/lib/automations/prompt-based.ts. The worker always
// normalises it over DEFAULT_PROMPT_CONFIG, so partial/old configs never break replies.

export type Tone = "friendly" | "professional" | "salesy" | "formal";
export type ResponseLength = "short" | "medium" | "detailed";

export interface PromptAutomationConfig {
    business_name: string;
    business_type: string;
    /** the main prompt: who the business is, what it sells, how to talk */
    system_prompt: string;
    /** extra facts — products, prices, timings, policies, FAQs */
    knowledge_base: string;
    tone: Tone;
    response_length: ResponseLength;
    /** "auto" = reply in the customer's language */
    language: string;
    use_emojis: boolean;
    allowed_topics: string[];
    restricted_topics: string[];
    fallback_mode: "reply" | "silent";
    fallback_message: string;
    reply_delay_seconds: number;
    active_hours: { enabled: boolean; timezone: string; days: string[]; start: string; end: string };
    excluded_numbers: string[];
    handover: { enabled: boolean; keywords: string[]; message: string; pause_hours: number };
    /** when a person replies in a chat (dashboard, phone, API, MCP), every bot stays quiet there this long; 0 = never */
    human_reply_pause_hours: number;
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
};

const TONES: Tone[] = ["friendly", "professional", "salesy", "formal"];
const LENGTHS: ResponseLength[] = ["short", "medium", "detailed"];

const str = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const num = (v: unknown, d: number, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d;
const list = (v: unknown, d: string[]) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : d;
const oneOf = <T extends string>(v: unknown, opts: T[], d: T): T => (opts.includes(v as T) ? (v as T) : d);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

export const normalizePromptConfig = (raw: unknown): PromptAutomationConfig => {
    const r = obj(raw);
    const d = DEFAULT_PROMPT_CONFIG;
    const hours = obj(r.active_hours);
    const handover = obj(r.handover);
    return {
        business_name: str(r.business_name, d.business_name),
        business_type: str(r.business_type, d.business_type),
        system_prompt: str(r.system_prompt, d.system_prompt),
        knowledge_base: str(r.knowledge_base, d.knowledge_base),
        tone: oneOf(r.tone, TONES, d.tone),
        response_length: oneOf(r.response_length, LENGTHS, d.response_length),
        language: str(r.language, d.language).trim() || "auto",
        use_emojis: bool(r.use_emojis, d.use_emojis),
        allowed_topics: list(r.allowed_topics, d.allowed_topics),
        restricted_topics: list(r.restricted_topics, d.restricted_topics),
        fallback_mode: oneOf(r.fallback_mode, ["reply", "silent"], d.fallback_mode),
        fallback_message: str(r.fallback_message, d.fallback_message),
        reply_delay_seconds: num(r.reply_delay_seconds, d.reply_delay_seconds, 0, 300),
        active_hours: {
            enabled: bool(hours.enabled, d.active_hours.enabled),
            timezone: str(hours.timezone, d.active_hours.timezone),
            days: list(hours.days, d.active_hours.days),
            start: str(hours.start, d.active_hours.start),
            end: str(hours.end, d.active_hours.end),
        },
        excluded_numbers: list(r.excluded_numbers, d.excluded_numbers),
        handover: {
            enabled: bool(handover.enabled, d.handover.enabled),
            keywords: list(handover.keywords, d.handover.keywords),
            message: str(handover.message, d.handover.message),
            pause_hours: num(handover.pause_hours, d.handover.pause_hours, 0, 720),
        },
        human_reply_pause_hours: num(r.human_reply_pause_hours, d.human_reply_pause_hours, 0, 720),
    };
};
