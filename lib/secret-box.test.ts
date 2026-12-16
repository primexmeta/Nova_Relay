import { describe, expect, it, beforeEach } from "vitest"

describe("secret box", () => {
    beforeEach(() => {
        process.env.APP_SECRET = "test-app-secret"
    })

    it("opens what it sealed, and every seal differs", async () => {
        const { seal, open } = await import("./secret-box")
        const a = seal("sk-ant-example-1234")
        expect(open(a)).toBe("sk-ant-example-1234")
        expect(seal("sk-ant-example-1234")).not.toBe(a)
        expect(a).not.toContain("sk-ant")
    })

    it("returns null for damaged values or another app secret", async () => {
        const { seal, open } = await import("./secret-box")
        const a = seal("secret")
        const parts = a.split(".")
        parts[3] = parts[3].slice(0, -2) + (parts[3].endsWith("AA") ? "BB" : "AA")
        expect(open(parts.join("."))).toBeNull()
        expect(open("garbage")).toBeNull()
        expect(open(null)).toBeNull()
        process.env.APP_SECRET = "a-different-secret"
        expect(open(a)).toBeNull()
    })
})
