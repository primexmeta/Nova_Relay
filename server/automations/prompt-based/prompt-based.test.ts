import { describe, expect, test } from "vitest";
import { DEFAULT_PROMPT_CONFIG, normalizePromptConfig } from "./config";
import { containsKeyword, decide, isExcludedNumber, isWithinActiveHours } from "./decide";
import { buildBusinessPrompt } from "./prompt";

const cfg = (over: Record<string, unknown> = {}) => normalizePromptConfig({ ...DEFAULT_PROMPT_CONFIG, ...over });

describe("normalizePromptConfig", () => {
    test("fills defaults for empty / garbage input", () => {
        expect(normalizePromptConfig(null)).toEqual(DEFAULT_PROMPT_CONFIG);
        expect(normalizePromptConfig({ tone: "angry", reply_delay_seconds: -5, allowed_topics: ["a", 3, " "] })).toMatchObject({
            tone: "friendly",
            reply_delay_seconds: 0,
            allowed_topics: ["a"],
        });
    });

    test("keeps the config migrated from ai_prompt_config", () => {
        const c = normalizePromptConfig({ system_prompt: "We sell shoes", fallback_mode: "silent", reply_delay_seconds: 10 });
        expect(c.system_prompt).toBe("We sell shoes");
        expect(c.fallback_mode).toBe("silent");
        expect(c.handover.enabled).toBe(true);
    });
});

describe("containsKeyword", () => {
    test("matches whole words only, case-insensitive", () => {
        expect(containsKeyword("Can I talk to a HUMAN?", ["human"])).toBe("human");
        expect(containsKeyword("this is fine", ["hi"])).toBeNull();
        expect(containsKeyword("मुझे agent chahiye", ["agent"])).toBe("agent");
    });
});

describe("isExcludedNumber", () => {
    test("matches with or without country code / formatting", () => {
        expect(isExcludedNumber("919876543210@c.us", ["+91 98765 43210"])).toBe(true);
        expect(isExcludedNumber("919876543210@c.us", ["9876543210"])).toBe(true);
        expect(isExcludedNumber("919876543210@c.us", ["9123456789"])).toBe(false);
        expect(isExcludedNumber("919876543210@c.us", ["12"])).toBe(false);
    });
});

describe("isWithinActiveHours", () => {
    const hours = { enabled: true, timezone: "UTC", days: ["mon"], start: "10:00", end: "19:00" };
    test("disabled = always active", () => {
        expect(isWithinActiveHours({ ...hours, enabled: false }, new Date("2026-10-18T03:00:00Z"))).toBe(true);
    });
    test("day + time window", () => {
        expect(isWithinActiveHours(hours, new Date("2026-10-19T12:00:00Z"))).toBe(true); // Monday
        expect(isWithinActiveHours(hours, new Date("2026-10-19T20:00:00Z"))).toBe(false);
        expect(isWithinActiveHours(hours, new Date("2026-10-20T12:00:00Z"))).toBe(false); // Tuesday
    });
    test("overnight window belongs to the day it started", () => {
        const night = { ...hours, start: "22:00", end: "06:00" };
        expect(isWithinActiveHours(night, new Date("2026-10-19T23:00:00Z"))).toBe(true); // Mon 23:00
        expect(isWithinActiveHours(night, new Date("2026-10-20T05:00:00Z"))).toBe(true); // Tue 05:00 (Mon night)
        expect(isWithinActiveHours(night, new Date("2026-10-21T05:00:00Z"))).toBe(false); // Wed 05:00 (Tue night)
    });
    test("bad timezone does not throw", () => {
        expect(() => isWithinActiveHours({ ...hours, timezone: "Mars/Base" }, new Date())).not.toThrow();
    });
});

describe("decide", () => {
    test("handover wins, even while paused", () => {
        expect(decide(cfg(), "I want to talk to a human", true)).toMatchObject({ action: "handover" });
    });
    test("paused contact gets no AI reply", () => {
        expect(decide(cfg(), "price?", true)).toEqual({ action: "paused" });
    });
    test("restricted topic → fallback or silent", () => {
        expect(decide(cfg({ restricted_topics: ["politics"] }), "what about politics", false)).toMatchObject({ action: "fallback" });
        expect(decide(cfg({ restricted_topics: ["politics"], fallback_mode: "silent" }), "politics", false)).toMatchObject({ action: "silent" });
    });
    test("normal message → ai", () => {
        expect(decide(cfg(), "What are your timings?", false)).toEqual({ action: "ai" });
    });
    test("handover off → keyword goes to AI", () => {
        expect(decide(cfg({ handover: { ...DEFAULT_PROMPT_CONFIG.handover, enabled: false } }), "human", false)).toEqual({ action: "ai" });
    });
});

describe("buildBusinessPrompt", () => {
    test("includes business details, knowledge and style rules", () => {
        const p = buildBusinessPrompt(cfg({
            business_name: "Sharma Sweets",
            business_type: "sweet shop",
            system_prompt: "We make fresh sweets daily.",
            knowledge_base: "Kaju katli ₹900/kg",
            language: "Hindi",
            use_emojis: false,
        }));
        expect(p).toContain("Sharma Sweets (sweet shop)");
        expect(p).toContain("Kaju katli ₹900/kg");
        expect(p).toContain("Always reply in Hindi.");
        expect(p).toContain("Do not use emojis.");
    });
    test("is deterministic (cache-friendly)", () => {
        expect(buildBusinessPrompt(cfg({ system_prompt: "x" }))).toBe(buildBusinessPrompt(cfg({ system_prompt: "x" })));
    });
});

describe("isWithinActiveHours: start == end", () => {
    test("means the whole (allowed) day, not never", () => {
        const hours = { enabled: true, timezone: "UTC", days: ["fri"], start: "00:00", end: "00:00" };
        expect(isWithinActiveHours(hours, new Date("2026-12-18T00:00:00Z"))).toBe(true); // Friday
        expect(isWithinActiveHours(hours, new Date("2026-12-18T23:59:00Z"))).toBe(true);
        expect(isWithinActiveHours(hours, new Date("2026-12-19T10:00:00Z"))).toBe(false); // Saturday
    });
});
