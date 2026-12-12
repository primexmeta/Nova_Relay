import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// Customer-supplied URLs are vetted by the same code in the worker and the dashboard. The behaviour is tested in the worker.
test("lib/safe-fetch.ts matches the worker copy", () => {
    const body = (p: string) => readFileSync(p, "utf8").replace(/\r\n/g, "\n").split("\n").filter((l) => !l.startsWith("// KEEP IN SYNC")).join("\n")
    expect(body(join(import.meta.dir, "safe-fetch.ts"))).toBe(body(join(import.meta.dir, "..", "..", "worker", "src", "config", "src", "safeFetch.ts")))
})
