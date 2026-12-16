import { readFileSync, readdirSync, statSync } from "node:fs"
import { join, relative } from "node:path"
import { expect, test } from "vitest"

// Every function exported from a "use server" file is a public HTTP endpoint. Each must check the owner first,
// except the few that exist for signed-out visitors (sign-in and first-run sign-up).
const PUBLIC = new Set([
    "app/login/actions.ts:ownerSetupNeeded",
    "app/login/actions.ts:createOwner",
    "app/login/actions.ts:signInOwner",
    "app/login/actions.ts:verifySignInCode", // needs the signed ticket a right password gives
    "app/login/dev-actions.ts:isDevLoginEnabled",
    "app/login/dev-actions.ts:devSignIn",
    "lib/auth.actions.ts:getUser", // returns the caller's own session, or null
    "lib/auth.actions.ts:logout",
    "app/profile-actions.ts:updateOwnerPassword", // checked inside changeOwnerPassword
])

const root = join(__dirname, "..", "..")
const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
        const p = join(dir, name)
        if (name === "node_modules" || name.startsWith(".")) return []
        return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(name) && !name.endsWith(".test.ts") ? [p] : []
    })

test("every exported server action checks the owner", () => {
    const missing: string[] = []
    let checked = 0
    for (const file of [...walk(join(root, "app")), ...walk(join(root, "lib")), ...walk(join(root, "components"))]) {
        const src = readFileSync(file, "utf8")
        if (!/^\s*["']use server["']/.test(src)) continue
        const rel = relative(root, file).replace(/\\/g, "/")
        const re = /export\s+(?:async\s+function\s+(\w+)\s*\(|const\s+(\w+)\s*=\s*async\b)/g
        for (let m = re.exec(src); m; m = re.exec(src)) {
            const name = (m[1] ?? m[2])!
            // the function body's first statements
            const head = src.slice(m.index, m.index + 600)
            checked++
            if (PUBLIC.has(`${rel}:${name}`)) continue
            if (!/requireOwner\(\)/.test(head)) missing.push(`${rel}:${name}`)
        }
    }
    expect(checked).toBeGreaterThan(50)
    expect(missing).toEqual([])
})
