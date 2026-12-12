import { describe, expect, test } from "bun:test";
import { DEFAULT_MODERATION_CONFIG, normalizeModerationConfig } from "./config";
import { addStrike, findBlockedWords, normalizeText } from "./match";

describe("normalizeModerationConfig", () => {
    test("defaults, words lowercased + de-duped, bad categories dropped", () => {
        expect(normalizeModerationConfig(null)).toEqual(DEFAULT_MODERATION_CONFIG);
        const c = normalizeModerationConfig({ words: [" Idiot ", "idiot", "", 5], ai: { categories: ["hate", "nope"] }, strikes: { limit: 0 } });
        expect(c.words).toEqual(["idiot"]);
        expect(c.ai.categories).toEqual(["hate"]);
        expect(c.strikes.limit).toBe(1);
    });
});

describe("findBlockedWords", () => {
    const words = ["idiot", "get out", "kutta"];
    test("whole-word mode", () => {
        expect(findBlockedWords("You are an IDIOT!", words, "word", false)).toEqual(["idiot"]);
        expect(findBlockedWords("idiotic plan", words, "word", false)).toEqual([]);
        expect(findBlockedWords("please get out now", words, "word", false)).toEqual(["get out"]);
    });
    test("contains mode catches the word inside others", () => {
        expect(findBlockedWords("idiotic plan", words, "contains", false)).toEqual(["idiot"]);
    });
    test("smart match catches common tricks", () => {
        expect(findBlockedWords("you 1d10t", words, "word", true)).toEqual(["idiot"]);
        expect(findBlockedWords("i.d.i.o.t", words, "word", true)).toEqual(["idiot"]);
        expect(findBlockedWords("iiiidiooooot", words, "word", true)).toEqual(["idiot"]);
        expect(findBlockedWords("k u t t a", words, "word", true)).toEqual(["kutta"]);
        expect(findBlockedWords("1d10t", words, "word", false)).toEqual([]);
    });
    test("no false positive on normal text", () => {
        expect(findBlockedWords("Good morning everyone, see you at 10", words, "word", true)).toEqual([]);
    });
    test("accents are ignored", () => {
        expect(normalizeText("Idíót", false)).toBe("idiot");
    });
});

describe("addStrike", () => {
    test("counts within the window and resets after it", () => {
        const s1 = addStrike(null, 0, 24);
        const s2 = addStrike(s1, 3_600_000, 24);
        expect(s2.count).toBe(2);
        expect(addStrike(s2, 25 * 3_600_000, 24)).toEqual({ count: 1, since: 25 * 3_600_000 });
    });
});
