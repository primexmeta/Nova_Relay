// Secrets the app needs but nobody should have to invent: the key that signs login sessions and API tokens, and the
// MCP API key. Taken from the environment when set (APP_SECRET, MCP_API_KEY); otherwise generated once and kept in
// DATA_DIR/secrets.json, so a fresh clone runs without configuration and keeps working across restarts.

import fs from "node:fs"
import path from "node:path"
import { randomBytes } from "node:crypto"

const dataDir = () => path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR?.trim() || path.join(process.cwd(), "data"))

type Secrets = { app_secret?: string; mcp_api_key?: string }

const load = (): Secrets => {
    try {
        return JSON.parse(fs.readFileSync(path.join(dataDir(), "secrets.json"), "utf8")) as Secrets
    } catch {
        return {}
    }
}

/** Puts APP_SECRET and MCP_API_KEY in process.env, generating and saving them on first run. Safe to call often. */
export const ensureSecrets = (): void => {
    if (process.env.APP_SECRET?.trim() && process.env.MCP_API_KEY?.trim()) return
    const saved = load()
    let changed = false
    if (!saved.app_secret) { saved.app_secret = randomBytes(32).toString("hex"); changed = true }
    if (!saved.mcp_api_key) { saved.mcp_api_key = `mcp_${randomBytes(24).toString("hex")}`; changed = true }
    if (changed) {
        fs.mkdirSync(dataDir(), { recursive: true })
        fs.writeFileSync(path.join(dataDir(), "secrets.json"), JSON.stringify(saved, null, 2), { mode: 0o600 })
    }
    if (!process.env.APP_SECRET?.trim()) process.env.APP_SECRET = saved.app_secret
    if (!process.env.MCP_API_KEY?.trim()) process.env.MCP_API_KEY = saved.mcp_api_key
}

export const appSecret = (): string => {
    ensureSecrets()
    return process.env.APP_SECRET!
}
