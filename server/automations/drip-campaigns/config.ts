// Config contract for the "Drip campaigns" card (automations.key = 'drip_campaigns').
// One sequence per WhatsApp number: a chat is enrolled once (on trigger match) and gets
// each step after the delay since the previous one -- never re-enrolled once active,
// completed, or manually stopped.

export interface DripStep {
    id: string;
    delay_hours: number;
    message: string;
}

export interface DripCampaignsConfig {
    trigger: "always" | "keywords";
    trigger_keywords: string[];
    steps: DripStep[];
    excluded_numbers: string[];
}

const newStepId = () => Math.random().toString(36).slice(2, 10);

export const DEFAULT_DRIP_CAMPAIGNS_CONFIG: DripCampaignsConfig = {
    trigger: "keywords",
    trigger_keywords: ["info", "pricing", "interested"],
    steps: [
        { id: newStepId(), delay_hours: 0, message: "Thanks for reaching out! Here's a bit more about what we offer. 👋" },
        { id: newStepId(), delay_hours: 24, message: "Just checking in — any questions so far? Happy to help. 🙂" },
        { id: newStepId(), delay_hours: 72, message: "Last note from us for now — let us know whenever you're ready. 🙌" },
    ],
    excluded_numbers: [],
};

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const strList = (v: unknown, fallback: string[] = []): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fallback);

const normalizeStep = (v: unknown): DripStep | null => {
    const r = obj(v);
    if (typeof r.message !== "string") return null;
    return {
        id: typeof r.id === "string" && r.id ? r.id : newStepId(),
        delay_hours: Number.isFinite(Number(r.delay_hours)) ? Math.max(0, Number(r.delay_hours)) : 24,
        message: r.message,
    };
};

export function normalizeDripCampaignsConfig(raw: unknown): DripCampaignsConfig {
    const r = obj(raw);
    const d = DEFAULT_DRIP_CAMPAIGNS_CONFIG;
    const steps = Array.isArray(r.steps) ? r.steps.map(normalizeStep).filter((s): s is DripStep => s !== null) : d.steps;
    return {
        trigger: r.trigger === "always" ? "always" : "keywords",
        trigger_keywords: strList(r.trigger_keywords, d.trigger_keywords),
        steps,
        excluded_numbers: strList(r.excluded_numbers),
    };
}
