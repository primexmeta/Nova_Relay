import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** 32 random bytes, base64url, with a prefix (mkt_at_, mkt_rt_ ...). */
export const newSecret = (prefix = ""): string => `${prefix}${randomBytes(32).toString("base64url")}`;

/** What is stored instead of a token, code or client secret. */
export const sha256Hex = (value: string): string => createHash("sha256").update(value, "utf8").digest("hex");

/** PKCE S256: base64url(sha256(verifier)) */
export const pkceChallenge = (verifier: string): string => createHash("sha256").update(verifier, "ascii").digest("base64url");

export const safeEqual = (a: string, b: string): boolean => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
};

/** RFC 7636: 43-128 characters of [A-Za-z0-9-._~] */
export const isValidVerifier = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9\-._~]{43,128}$/.test(v);

export const isoIn = (seconds: number, from = Date.now()): string => new Date(from + seconds * 1000).toISOString();
export const nowIso = (): string => new Date().toISOString();
