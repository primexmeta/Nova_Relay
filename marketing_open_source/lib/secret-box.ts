import crypto from "node:crypto"
import { appSecret } from "./secret"

// Encrypts values the app must store but never show again (the AI provider key). AES-256-GCM with a key derived from
// the app secret (APP_SECRET or DATA_DIR/secrets.json), so a copied database alone does not reveal them.
// Changing the app secret makes stored values unreadable: they then read as "not set" and must be entered again.

// "marketing-ai" is the app's old name; it stays here because it is part of the key, so saved secrets keep opening.
const key = () => Buffer.from(crypto.hkdfSync("sha256", appSecret(), "marketing-ai", "secret-box v1", 32))

export const seal = (plain: string): string => {
    const iv = crypto.randomBytes(12)
    const c = crypto.createCipheriv("aes-256-gcm", key(), iv)
    const data = Buffer.concat([c.update(plain, "utf8"), c.final()])
    return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), data.toString("base64url")].join(".")
}

/** The plain value, or null when it is missing, damaged or was sealed with another app secret. */
export const open = (sealed: string | null | undefined): string | null => {
    if (!sealed) return null
    const [v, iv, tag, data] = sealed.split(".")
    if (v !== "v1" || !iv || !tag || !data) return null
    try {
        const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"))
        d.setAuthTag(Buffer.from(tag, "base64url"))
        return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8")
    } catch {
        return null
    }
}
