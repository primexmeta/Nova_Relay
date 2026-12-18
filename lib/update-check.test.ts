import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test, vi } from "vitest"
import { checkForUpdate, compareVersions, currentCommit, updateCommand } from "./update-check"

const A = "a".repeat(40)
const B = "b".repeat(40)

afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
})

describe("compareVersions", () => {
    test("orders dotted numbers", () => {
        expect(compareVersions("0.2.0", "0.1.9")).toBe(1)
        expect(compareVersions("v1.0", "1.0.0")).toBe(0)
        expect(compareVersions("1.0.0-beta", "1.0.1")).toBe(-1)
    })
})

describe("currentCommit", () => {
    test("reads a loose ref, a packed ref and a detached HEAD", () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uc-"))
        const git = path.join(dir, ".git")
        fs.mkdirSync(path.join(git, "refs", "heads"), { recursive: true })
        fs.writeFileSync(path.join(git, "HEAD"), "ref: refs/heads/main\n")
        fs.writeFileSync(path.join(git, "refs", "heads", "main"), A + "\n")
        expect(currentCommit(dir)).toBe(A)
        fs.rmSync(path.join(git, "refs", "heads", "main"))
        fs.writeFileSync(path.join(git, "packed-refs"), `# pack-refs\n${B} refs/heads/main\n`)
        expect(currentCommit(dir)).toBe(B)
        fs.writeFileSync(path.join(git, "HEAD"), A)
        expect(currentCommit(dir)).toBe(A)
        expect(currentCommit(os.tmpdir() + "/does-not-exist")).toBeNull()
    })
})

describe("updateCommand", () => {
    test("deploy on an https server, setup on a local copy", () => {
        vi.stubEnv("APP_PUBLIC_URL", "https://relay.example.com")
        expect(updateCommand()).toBe("git pull && npm run deploy -- --domain relay.example.com")
        vi.stubEnv("APP_PUBLIC_URL", "http://localhost:3000")
        expect(updateCommand()).toBe("git pull && npm run setup")
    })
})

describe("checkForUpdate", () => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })

    test("reports an update when GitHub's main is ahead, by version when the commit is unknown", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) => {
            if (url.includes("/commits/main")) return reply({ sha: B, commit: { message: "Add things\n\nbody", committer: { date: "2026-12-01T00:00:00Z" } } })
            if (url.includes("raw.githubusercontent.com")) return reply({ version: "99.0.0" })
            if (url.includes("/compare/")) return reply({ message: "Not Found" }, 404)
            throw new Error("unexpected " + url)
        }))
        const s = await checkForUpdate()
        expect(s.latest?.commit).toBe(B)
        expect(s.latest?.message).toBe("Add things")
        expect(s.available).toBe(true)
        expect(s.error).toBeNull()
    })

    test("a failure keeps the last answer and says why", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => reply({}, 403)))
        const s = await checkForUpdate()
        expect(s.error).toMatch(/limit .* used up/)
        expect(s.available).toBe(true)
    })

    test("the API's rate limit alone does not stop the check: the version number decides", async () => {
        vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.includes("raw.githubusercontent.com") ? reply({ version: "0.0.1" }) : reply({}, 403))))
        const s = await checkForUpdate()
        expect(s.error).toBeNull()
        expect(s.latest).toMatchObject({ version: "0.0.1", commit: null })
        expect(s.available).toBe(false)
    })

    test("UPDATE_CHECK=0 asks nobody", async () => {
        vi.stubEnv("UPDATE_CHECK", "0")
        const f = vi.fn()
        vi.stubGlobal("fetch", f)
        const s = await checkForUpdate()
        expect(s.disabled).toBe(true)
        expect(f).not.toHaveBeenCalled()
    })
})
