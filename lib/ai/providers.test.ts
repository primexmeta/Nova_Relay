import { describe, expect, it } from "vitest"
import { tableByName } from "../db/schema"
import { PROVIDERS, PROVIDER_TYPES } from "./catalog"
import { AI_FEATURES, SLOTS } from "./features"
import { makeProvider } from "./providers"

describe("AI providers", () => {
    it("the credentials table accepts exactly the providers the page offers", () => {
        const col = tableByName.get("credentials")!.columns.type
        expect([...(col.oneOf ?? [])].sort()).toEqual([...PROVIDER_TYPES].sort())
    })

    it("every OpenAI-style provider has a fixed endpoint or asks for one", () => {
        for (const p of PROVIDERS.filter((x) => x.type !== "anthropic")) {
            expect(p.baseUrl !== undefined || p.fields.some((f) => f.key === "baseUrl")).toBe(true)
            if (p.baseUrl === null) expect(p.fields.some((f) => f.key === "baseUrl" && f.required)).toBe(true)
        }
    })

    it("refuses a connection missing what it needs", () => {
        expect(() => makeProvider("openai", {})).toThrow("API key missing")
        expect(() => makeProvider("ollama", {})).toThrow("Base URL missing")
        expect(() => makeProvider("nope", { apiKey: "x" })).toThrow("Unknown provider")
        expect(makeProvider("ollama", { baseUrl: "http://localhost:11434" })).toBeTruthy()
    })

    it("slots are the two roles plus every feature, with no duplicates", () => {
        expect(SLOTS.slice(0, 2)).toEqual(["main", "fast"])
        expect(new Set(SLOTS).size).toBe(2 + AI_FEATURES.length)
    })
})
