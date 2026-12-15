// Pure blocked-word matching and strike counting — no WhatsApp or DB access.

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b", "@": "a", "$": "s", "!": "i", "|": "i" };

/** lowercase + strip accents; with `smart`, also undo leetspeak and squash repeats (baaad → bad). */
export const normalizeText = (text: string, smart: boolean): string => {
    let t = text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "");
    if (smart) {
        t = t.replace(/[0134578@$!|]/g, (c) => LEET[c] ?? c);
        t = t.replace(/(\p{L})\1{2,}/gu, "$1");
    }
    return t;
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const cache = new Map<string, RegExp>();

/**
 * Builds a matcher for one blocked word. With `smart`, letters may be separated by
 * dots, dashes, spaces, stars or underscores ("b.a.d", "b a d") and repeated.
 */
const patternFor = (word: string, mode: "word" | "contains", smart: boolean): RegExp => {
    const key = `${mode}|${smart}|${word}`;
    const hit = cache.get(key);
    if (hit) return hit;
    if (cache.size > 5000) cache.clear();
    const w = normalizeText(word, smart);
    const body = smart
        ? [...w].map((ch) => (/\s/.test(ch) ? "[\\s._*-]*" : `${escapeRegExp(ch)}+`)).join("[\\s._*-]*")
        : escapeRegExp(w);
    const re = mode === "contains"
        ? new RegExp(body, "u")
        : new RegExp(`(^|[^\\p{L}\\p{N}])${body}($|[^\\p{L}\\p{N}])`, "u");
    cache.set(key, re);
    return re;
};

/** Every blocked word found in the message (as configured). */
export const findBlockedWords = (text: string, words: string[], mode: "word" | "contains", smart: boolean): string[] => {
    const t = normalizeText(text, smart);
    return words.filter((w) => w.trim() && patternFor(w, mode, smart).test(t));
};

export interface StrikeData {
    count: number;
    /** start of the current counting window (ms) */
    since: number;
}

/** Adds a strike; the count resets once `windowHours` have passed since the first one. */
export const addStrike = (prev: StrikeData | null, now: number, windowHours: number): StrikeData =>
    !prev || now - prev.since > windowHours * 3_600_000 ? { count: 1, since: now } : { count: prev.count + 1, since: prev.since };

export const render = (template: string, vars: Record<string, string | number>): string =>
    template.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
