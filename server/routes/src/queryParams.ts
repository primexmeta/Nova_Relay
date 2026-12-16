import type { Request } from "express";

// Small readers for query-string values on GET routes. Each returns undefined when the value is absent,
// or the string "bad" when it is present but not usable, so the route can answer 400.

const raw = (req: Request, key: string): string | undefined => {
    const v = req.query[key];
    if (Array.isArray(v)) return typeof v[0] === "string" ? v[0] : undefined;
    return typeof v === "string" && v !== "" ? v : undefined;
};

export const qStr = (req: Request, key: string): string | undefined => raw(req, key)?.trim() || undefined;

export const qInt = (req: Request, key: string): number | undefined | "bad" => {
    const v = raw(req, key);
    if (v === undefined) return undefined;
    const n = Number(v);
    return Number.isInteger(n) ? n : "bad";
};

export const qBool = (req: Request, key: string): boolean | undefined | "bad" => {
    const v = raw(req, key)?.toLowerCase();
    if (v === undefined) return undefined;
    if (v === "true" || v === "1") return true;
    if (v === "false" || v === "0") return false;
    return "bad";
};

/** The first query key whose value was "bad", or null. */
export const firstBad = (values: Record<string, unknown>): string | null => {
    for (const [k, v] of Object.entries(values)) if (v === "bad") return k;
    return null;
};
