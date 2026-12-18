// Template message types: what a campaign template sends besides plain text. Shared by the template editor, the
// REST API, the MCP tools and the campaign sender, so every path checks a template the same way. No server imports.

export const TEMPLATE_TYPES = ["text", "poll", "event", "location", "contact"] as const;
export type TemplateType = (typeof TEMPLATE_TYPES)[number];

export const TEMPLATE_TYPE_LABELS: Record<TemplateType, string> = {
    text: "Message",
    poll: "Poll",
    event: "Event",
    location: "Location",
    contact: "Contact card",
};

export interface PollPayload {
    question: string;
    options: string[];
    allow_multiple: boolean;
}

export interface EventPayload {
    name: string;
    /** ISO date-time */
    start: string;
    end: string | null;
    description: string | null;
    location: string | null;
    /** a WhatsApp call link for the event */
    call: "none" | "voice" | "video";
}

export interface LocationPayload {
    latitude: number;
    longitude: number;
    name: string | null;
    address: string | null;
    url: string | null;
}

export interface ContactPayload {
    name: string;
    phone: string;
    company: string | null;
    email: string | null;
}

export type TemplatePayload = PollPayload | EventPayload | LocationPayload | ContactPayload;

export const POLL_LIMITS = { question: 255, option: 100, minOptions: 2, maxOptions: 12 } as const;

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const opt = (v: unknown, max: number): string | null => {
    const s = str(v);
    return s ? s.slice(0, max) : null;
};

export const isTemplateType = (v: unknown): v is TemplateType => typeof v === "string" && (TEMPLATE_TYPES as readonly string[]).includes(v);

/**
 * Checks and cleans the payload of a non-text template. Returns the payload to store, or a problem in plain words.
 * A text template has no payload (null).
 */
export function normalizeTemplatePayload(type: TemplateType, raw: unknown): { payload: TemplatePayload | null } | { error: string } {
    if (type === "text") return { payload: null };
    let p: Record<string, unknown> = {};
    if (typeof raw === "string") {
        try {
            p = JSON.parse(raw) as Record<string, unknown>;
        } catch {
            return { error: "payload is not valid JSON" };
        }
    } else if (raw && typeof raw === "object" && !Array.isArray(raw)) p = raw as Record<string, unknown>;
    else return { error: `a ${TEMPLATE_TYPE_LABELS[type].toLowerCase()} template needs a payload` };

    if (type === "poll") {
        const question = str(p.question);
        if (!question) return { error: "The poll needs a question" };
        if (question.length > POLL_LIMITS.question) return { error: `The poll question is longer than ${POLL_LIMITS.question} characters` };
        const options = (Array.isArray(p.options) ? p.options : []).map(str).filter(Boolean);
        if (options.length < POLL_LIMITS.minOptions) return { error: `The poll needs at least ${POLL_LIMITS.minOptions} options` };
        if (options.length > POLL_LIMITS.maxOptions) return { error: `A poll can have at most ${POLL_LIMITS.maxOptions} options` };
        const long = options.find((o) => o.length > POLL_LIMITS.option);
        if (long) return { error: `Poll options can be at most ${POLL_LIMITS.option} characters ("${long.slice(0, 20)}…")` };
        if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return { error: "Poll options must all be different" };
        return { payload: { question, options, allow_multiple: p.allow_multiple === true } };
    }

    if (type === "event") {
        const name = str(p.name);
        if (!name) return { error: "The event needs a name" };
        const start = Date.parse(str(p.start));
        if (Number.isNaN(start)) return { error: "The event needs a start date and time" };
        const endRaw = str(p.end);
        const end = endRaw ? Date.parse(endRaw) : null;
        if (end !== null && Number.isNaN(end)) return { error: "The event end is not a valid date and time" };
        if (end !== null && end <= start) return { error: "The event must end after it starts" };
        const call = p.call === "voice" || p.call === "video" ? p.call : "none";
        return {
            payload: {
                name: name.slice(0, 200),
                start: new Date(start).toISOString(),
                end: end === null ? null : new Date(end).toISOString(),
                description: opt(p.description, 2000),
                location: opt(p.location, 300),
                call,
            },
        };
    }

    if (type === "location") {
        const latitude = Number(p.latitude);
        const longitude = Number(p.longitude);
        if (str(p.latitude) === "" || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) return { error: "Latitude must be a number from -90 to 90" };
        if (str(p.longitude) === "" || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return { error: "Longitude must be a number from -180 to 180" };
        const url = opt(p.url, 2000);
        if (url && !/^https?:\/\//i.test(url)) return { error: "The location link must start with http:// or https://" };
        return { payload: { latitude, longitude, name: opt(p.name, 200), address: opt(p.address, 300), url } };
    }

    // contact card
    const name = str(p.name);
    if (!name) return { error: "The contact card needs a name" };
    const digits = str(p.phone).replace(/[^\d]/g, "");
    if (digits.length < 6 || digits.length > 16) return { error: "The contact card needs a phone number with country code" };
    const email = opt(p.email, 200);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "The contact card email is not valid" };
    return { payload: { name: name.slice(0, 200), phone: digits, company: opt(p.company, 200), email } };
}

/** One line describing a template's content, for lists. */
export function templateSummary(type: TemplateType | null | undefined, payload: unknown, body: string | null | undefined): string {
    const p = (payload ?? {}) as Record<string, unknown>;
    switch (type) {
        case "poll":
            return `${str(p.question)} (${Array.isArray(p.options) ? p.options.length : 0} options)`;
        case "event": {
            const d = Date.parse(str(p.start));
            return `${str(p.name)}${Number.isNaN(d) ? "" : ` · ${new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`}`;
        }
        case "location":
            return str(p.name) || str(p.address) || `${str(p.latitude)}, ${str(p.longitude)}`;
        case "contact":
            return `${str(p.name)} · +${str(p.phone)}`;
        default:
            return body ?? "";
    }
}

/** A vCard 3.0 for a contact card. waid makes WhatsApp show "Message" for the number. */
export function contactVCard(c: ContactPayload): string {
    const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/[,;]/g, (m) => `\\${m}`).replace(/\r?\n/g, " ");
    const lines = ["BEGIN:VCARD", "VERSION:3.0", `FN:${esc(c.name)}`, `N:;${esc(c.name)};;;`];
    if (c.company) lines.push(`ORG:${esc(c.company)}`);
    lines.push(`TEL;type=CELL;type=VOICE;waid=${c.phone}:+${c.phone}`);
    if (c.email) lines.push(`EMAIL:${esc(c.email)}`);
    lines.push("END:VCARD");
    return lines.join("\n");
}

/** Every text in a payload that may hold {{placeholders}}, filled in. */
export function fillPayload<T extends TemplatePayload | null>(type: TemplateType, payload: T, fill: (s: string) => string): T {
    if (!payload) return payload;
    if (type === "poll") {
        const p = payload as PollPayload;
        // options stay as written, so votes from everyone add up per option
        return { ...p, question: fill(p.question) } as T;
    }
    if (type === "event") {
        const p = payload as EventPayload;
        return { ...p, name: fill(p.name), description: p.description ? fill(p.description) : null } as T;
    }
    return payload;
}

/** Latitude and longitude from a Google Maps / Apple Maps link, or from "12.34, 56.78". */
export function coordsFromText(text: string): { latitude: string; longitude: string } | null {
    let t = text.trim()
    try {
        t = decodeURIComponent(t)
    } catch {
        // a stray % while typing: read it as it is
    }
    const patterns = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /[?&](?:q|query|ll|daddr|destination)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/, /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/]
    for (const re of patterns) {
        const m = t.match(re)
        if (m && Math.abs(Number(m[1])) <= 90 && Math.abs(Number(m[2])) <= 180) return { latitude: m[1], longitude: m[2] }
    }
    return null
}
