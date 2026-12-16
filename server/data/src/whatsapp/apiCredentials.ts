import { createHash, timingSafeEqual } from "node:crypto";
import { db } from "../../../config/src/database";
import { log } from "../../../config/src/logger";

// The public WhatsApp REST API key lives in whatsapp_api_settings.phone_secret (one row, regenerated from the
// dashboard). phone_number is the optional number shown next to it.

const sameSecret = (a: string, b: string): boolean => {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && timingSafeEqual(x, y);
};

const readApiSettings = async (): Promise<{ phone_secret: string | null; phone_number: string | null } | null> => {
    const { data, error } = await db.from("whatsapp_api_settings").select("phone_secret, phone_number").limit(1).maybeSingle();
    if (error) {
        log.error("Error reading the WhatsApp API settings");
        return null;
    }
    return data;
};

/** True when `key` is the stored public API key. */
export const isPublicApiKey = async (key: string): Promise<boolean> => {
    if (!key) return false;
    const row = await readApiSettings();
    return Boolean(row?.phone_secret && sameSecret(row.phone_secret, key));
};

/**
 * POST /auth login: the stored key must match, and when a phone number is stored too it must match as well.
 * One answer for either being wrong.
 */
export const checkApiCredentials = async (phoneNumber: string, phoneSecret: string): Promise<boolean> => {
    const row = await readApiSettings();
    if (!row?.phone_secret || !sameSecret(row.phone_secret, phoneSecret)) return false;
    // "+1 415-555-0100" and "14155550100" are the same number
    const digits = (v: string) => String(v ?? "").replace(/\D/g, "");
    return !row.phone_number || digits(row.phone_number) === digits(phoneNumber);
};

/** A short fingerprint of the current public key: put in /v1/auth tokens, so a new key ends the tokens of the old one. */
export const publicKeyFingerprint = async (): Promise<string | null> => {
    const row = await readApiSettings();
    return row?.phone_secret ? createHash("sha256").update(`v1-auth.${row.phone_secret}`).digest("base64url").slice(0, 16) : null;
};
