// "Update available": the server compares this install with the public Nova Relay repository on GitHub every few
// hours, and the dashboard shows a banner when the main branch has moved on. Nothing is downloaded or changed here:
// the owner updates by running the command the banner shows. UPDATE_CHECK=0 turns the check off.
//
// The result lives on globalThis so the Express side (which runs the timer) and the Next.js pages (which read it)
// see the same value: they are separate module graphs in one process.

import fs from "node:fs"
import path from "node:path"

export const UPDATE_REPO = "primexmeta/Nova_Relay"
export const UPDATE_BRANCH = "main"
const EVERY_MS = 6 * 60 * 60 * 1000
const FIRST_AFTER_MS = 60 * 1000
const TIMEOUT_MS = 10_000

export type UpdateStatus = {
    /** UPDATE_CHECK=0 */
    disabled: boolean
    checkedAt: string | null
    current: { version: string; commit: string | null }
    latest: { version: string | null; commit: string | null; date: string | null; message: string | null } | null
    available: boolean
    /** how many commits main has that this install lacks, when this install is a git checkout */
    behindBy: number | null
    error: string | null
    /** what to run in the app's folder to update */
    command: string
    /** the command does not restart the app (a local copy): restart it afterwards */
    restartAfter: boolean
}

type Store = { status: UpdateStatus | null; running: Promise<UpdateStatus> | null; timer: NodeJS.Timeout | null }
const KEY = Symbol.for("nova-relay.update-check")
function store(): Store {
    const g = globalThis as unknown as Record<symbol, Store | undefined>
    return (g[KEY] ??= { status: null, running: null, timer: null })
}

export function updateCheckDisabled(): boolean {
    const v = (process.env.UPDATE_CHECK ?? "").trim().toLowerCase()
    return v === "0" || v === "false" || v === "off" || v === "no"
}

function root(): string {
    return process.cwd()
}

export function currentVersion(): string {
    try {
        const pkg = JSON.parse(fs.readFileSync(path.join(root(), "package.json"), "utf8")) as { version?: string }
        return pkg.version || "0.0.0"
    } catch {
        return "0.0.0"
    }
}

/** The commit this install is on, read from .git without running git. Null when it is not a git checkout. */
export function currentCommit(dir = root()): string | null {
    try {
        const gitDir = path.join(dir, ".git")
        if (!fs.statSync(gitDir).isDirectory()) return null
        const head = fs.readFileSync(path.join(gitDir, "HEAD"), "utf8").trim()
        if (/^[0-9a-f]{40}$/.test(head)) return head
        const ref = head.match(/^ref:\s*(.+)$/)?.[1]
        if (!ref) return null
        const loose = path.join(gitDir, ref)
        if (fs.existsSync(loose)) {
            const sha = fs.readFileSync(loose, "utf8").trim()
            return /^[0-9a-f]{40}$/.test(sha) ? sha : null
        }
        const packed = path.join(gitDir, "packed-refs")
        if (!fs.existsSync(packed)) return null
        for (const line of fs.readFileSync(packed, "utf8").split("\n")) {
            const [sha, name] = line.trim().split(" ")
            if (name === ref && /^[0-9a-f]{40}$/.test(sha)) return sha
        }
        return null
    } catch {
        return null
    }
}

/** -1, 0 or 1, comparing dotted version numbers (a pre-release suffix is ignored). */
export function compareVersions(a: string, b: string): number {
    const parts = (v: string) => v.replace(/^v/, "").split(/[-+]/)[0].split(".").map((n) => Number.parseInt(n, 10) || 0)
    const x = parts(a)
    const y = parts(b)
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const d = (x[i] ?? 0) - (y[i] ?? 0)
        if (d) return d > 0 ? 1 : -1
    }
    return 0
}

/** The command for this kind of install: a server set up with npm run deploy, or a local copy. */
export function updateCommand(): string {
    const pub = process.env.APP_PUBLIC_URL || ""
    try {
        const u = new URL(pub)
        if (u.protocol === "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") {
            return `git pull && npm run deploy -- --domain ${u.hostname}`
        }
    } catch {
        /* not set or not a URL: a local install */
    }
    return "git pull && npm run setup"
}

async function github<T>(url: string): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
    const res = await fetch(url, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "nova-relay-update-check" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cache: "no-store",
    })
    if (!res.ok) return { ok: false, status: res.status }
    return { ok: true, data: (await res.json()) as T }
}

type CommitJson = { sha: string; commit?: { message?: string; committer?: { date?: string } } }
type CompareJson = { status: "ahead" | "behind" | "identical" | "diverged"; ahead_by: number }

/** Asks GitHub now. Never throws: a failure is reported in `error` and keeps the last good answer's `available`. */
export async function checkForUpdate(): Promise<UpdateStatus> {
    const s = store()
    if (s.running) return s.running
    s.running = (async (): Promise<UpdateStatus> => {
        const current = { version: currentVersion(), commit: currentCommit() }
        const base: UpdateStatus = {
            disabled: updateCheckDisabled(),
            checkedAt: new Date().toISOString(),
            current,
            latest: null,
            available: false,
            behindBy: null,
            error: null,
            command: updateCommand(),
            restartAfter: !updateCommand().includes("deploy"),
        }
        if (base.disabled) return base
        try {
            const api = `https://api.github.com/repos/${UPDATE_REPO}`
            // the version number comes from raw.githubusercontent.com, which has no API rate limit
            let latestVersion: string | null = null
            let rawError: string | null = null
            try {
                const res = await fetch(`https://raw.githubusercontent.com/${UPDATE_REPO}/${UPDATE_BRANCH}/package.json`, {
                    signal: AbortSignal.timeout(TIMEOUT_MS),
                    cache: "no-store",
                })
                if (res.ok) latestVersion = ((await res.json()) as { version?: string }).version ?? null
                else rawError = `GitHub answered ${res.status}`
            } catch (e) {
                rawError = e instanceof Error ? e.message : String(e)
            }
            // the commit (to count changes since this copy) needs the API: 60 calls an hour per address, so it may fail
            const head = await github<CommitJson>(`${api}/commits/${UPDATE_BRANCH}`).catch(() => null)
            if (!head?.ok && !latestVersion) {
                const status = head && !head.ok ? head.status : null
                throw new Error(
                    status === 403 || status === 429
                        ? "GitHub's limit for this server's address is used up for now; the next check tries again"
                        : rawError || (status ? `GitHub answered ${status}` : "GitHub did not answer"),
                )
            }
            const latestSha = head?.ok ? head.data.sha : null
            const latest = {
                version: latestVersion,
                commit: latestSha,
                date: head?.ok ? (head.data.commit?.committer?.date ?? null) : null,
                message: head?.ok ? (head.data.commit?.message?.split("\n")[0]?.slice(0, 200) ?? null) : null,
            }
            let available = false
            let behindBy: number | null = null
            let decided = false
            if (current.commit && latestSha) {
                if (current.commit === latestSha) {
                    behindBy = 0
                    decided = true
                } else {
                    const cmp = await github<CompareJson>(`${api}/compare/${current.commit}...${latestSha}`).catch(() => null)
                    if (cmp?.ok) {
                        behindBy = cmp.data.ahead_by
                        available = (cmp.data.status === "ahead" || cmp.data.status === "diverged") && cmp.data.ahead_by > 0
                        decided = true
                    }
                    // 404: this commit is not on GitHub (local changes, a fork): fall back to the version number
                }
            }
            if (!decided && latestVersion) available = compareVersions(latestVersion, current.version) > 0
            return { ...base, latest, available, behindBy }
        } catch (e) {
            const prev = s.status
            const why = e instanceof Error ? (e.name === "TimeoutError" ? "GitHub did not answer in time" : e.message) : String(e)
            return {
                ...base,
                latest: prev?.latest ?? null,
                available: prev?.available ?? false,
                behindBy: prev?.behindBy ?? null,
                error: `Could not check for updates: ${why}`,
            }
        }
    })()
    try {
        const result = await s.running
        s.status = result
        return result
    } finally {
        s.running = null
    }
}

/** The last answer, without asking GitHub. */
export function getUpdateStatus(): UpdateStatus | null {
    return store().status
}

/** Checks a minute after start, then every 6 hours. Does nothing when UPDATE_CHECK=0 or in tests. */
export function startUpdateCheck(): void {
    const s = store()
    if (s.timer || updateCheckDisabled() || process.env.VITEST) return
    const first = setTimeout(() => {
        void checkForUpdate()
        s.timer = setInterval(() => void checkForUpdate(), EVERY_MS)
        s.timer.unref?.()
    }, FIRST_AFTER_MS)
    first.unref?.()
    s.timer = first
}
