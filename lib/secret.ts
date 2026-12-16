// Secrets the app needs but nobody should have to invent: the key that signs login sessions and API tokens, and the
// REST API key (env name MCP_API_KEY, kept for older installs; it works on /v1 only, MCP signs in with OAuth). Taken from the environment when set (APP_SECRET, MCP_API_KEY); otherwise generated once and kept in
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

/**
 * The REST API key and where it comes from: "generated" (kept in DATA_DIR/secrets.json, can be rotated from the REST
 * API page) or "env" (MCP_API_KEY set in .env or the environment, which secrets.json cannot override).
 */
export const mcpApiKeyInfo = (): { key: string; source: "env" | "generated" } => {
    ensureSecrets()
    const key = process.env.MCP_API_KEY!.trim()
    return { key, source: load().mcp_api_key === key ? "generated" : "env" }
}

/**
 * Make a new REST API key, save it to secrets.json and use it at once (the API reads the key per request), so the
 * old key stops working immediately. Refused when the key comes from the environment.
 */
export const rotateMcpApiKey = (): { key: string } | { error: string } => {
    if (mcpApiKeyInfo().source === "env") return { error: "MCP_API_KEY is set in .env. Change it there and restart the app." }
    const saved = load()
    saved.mcp_api_key = `mcp_${randomBytes(24).toString("hex")}`
    fs.mkdirSync(dataDir(), { recursive: true })
    fs.writeFileSync(path.join(dataDir(), "secrets.json"), JSON.stringify(saved, null, 2), { mode: 0o600 })
    process.env.MCP_API_KEY = saved.mcp_api_key
    return { key: saved.mcp_api_key }
}

export const appSecret = (): string => {
    ensureSecrets()
    return process.env.APP_SECRET!
}
