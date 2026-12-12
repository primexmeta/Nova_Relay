import { describe, expect, test } from "bun:test";
import { DEFAULT_AUTOMOD_CONFIG, anyRuleOn, normalizeAutomodConfig, type AutomodConfig } from "./config";
import {
    blockedLinks, capsPercent, countEmoji, findLinks, findViolation, isWhitelisted, mediaKindOf, pushActivity,
    type Activity, type AutomodMessage,
} from "./rules";
import { testAutomod } from "./index";

const msg = (text: string, extra: Partial<AutomodMessage> = {}): AutomodMessage =>
    ({ text, type: "chat", forwarded: false, forwarding_score: 0, mentions: 0, ...extra });

/** every rule off except the ones given */
const only = (rules: Partial<Record<keyof AutomodConfig["rules"], object>>): AutomodConfig => {
    const base = normalizeAutomodConfig({});
    const off = Object.fromEntries(Object.entries(base.rules).map(([k, v]) => [k, { ...v, enabled: false }]));
    const on = Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, { ...base.rules[k as keyof AutomodConfig["rules"]], enabled: true, ...v }]));
    return normalizeAutomodConfig({ ...base, rules: { ...off, ...on } });
};

const once = (text: string, now = 1_000_000): Activity => pushActivity(undefined, text, now, 600_000);

describe("normalizeAutomodConfig", () => {
    test("defaults and clamping", () => {
        expect(normalizeAutomodConfig(null)).toEqual(DEFAULT_AUTOMOD_CONFIG);
        const c = normalizeAutomodConfig({
            whitelist: ["+91 98765 43210", "12", 5],
            rules: { links: { allow: ["https://www.Shop.com/x", "shop.com", ""] }, flood: { max_messages: 0 }, media: { types: ["sticker", "nope"] }, caps: { action: "ban" } },
        });
        expect(c.whitelist).toEqual(["919876543210"]);
        expect(c.rules.links.allow).toEqual(["shop.com"]);
        expect(c.rules.flood.max_messages).toBe(2);
        expect(c.rules.media.types).toEqual(["sticker"]);
        expect(c.rules.caps.action).toBe("warn");
    });
    test("anyRuleOn ignores media with no types picked", () => {
        expect(anyRuleOn(only({ media: { types: [] } }))).toBe(false);
        expect(anyRuleOn(only({ media: { types: ["sticker"] } }))).toBe(true);
    });
});

describe("links", () => {
    test("finds plain, bare and hidden links", () => {
        expect(findLinks("visit https://example.com/page now")).toEqual(["https://example.com/page"]);
        expect(findLinks("go to www.example.org.")).toEqual(["www.example.org"]);
        expect(findLinks("join bit.ly/abc")).toEqual(["bit.ly/abc"]);
        expect(findLinks("shop[dot]com and deals (dot) in")).toEqual(["shop.com", "deals.in"]);
        expect(findLinks("mysite . com")).toEqual(["mysite.com"]);
    });
    test("no false positives on normal text", () => {
        expect(findLinks("meet at 10.30, price 1.5k. ok.")).toEqual([]);
        expect(findLinks("mail me at a@b.com")).toEqual([]);
        expect(findLinks("I use node.js and next.js")).toEqual([]);
        expect(findLinks("Done. In the evening")).toEqual([]);
    });
    test("allow-list and invite mode", () => {
        expect(blockedLinks("see shop.com and evil.com", "all", ["shop.com"])).toEqual(["evil.com"]);
        expect(blockedLinks("see blog.shop.com", "all", ["shop.com"])).toEqual([]);
        expect(blockedLinks("youtube.com/watch and https://chat.whatsapp.com/AbC123", "invites", [])).toEqual(["https://chat.whatsapp.com/AbC123"]);
        expect(blockedLinks("t.me/somegroup", "invites", [])).toEqual(["t.me/somegroup"]);
    });
});

describe("findViolation", () => {
    test("links", () => {
        const v = findViolation(only({ links: {} }), msg("check evil.com"), once("check evil.com"), 1_000_000);
        expect(v?.rule).toBe("links");
        expect(v?.action).toBe("delete_and_warn");
    });
    test("forwarded — only 'many times' by default", () => {
        const cfg = only({ forwarded: {} });
        expect(findViolation(cfg, msg("hi", { forwarded: true, forwarding_score: 1 }), once("hi"), 1_000_000)).toBeNull();
        expect(findViolation(cfg, msg("hi", { forwarded: true, forwarding_score: 5 }), once("hi"), 1_000_000)?.rule).toBe("forwarded");
        expect(findViolation(only({ forwarded: { only_frequent: false } }), msg("hi", { forwarded: true, forwarding_score: 1 }), once("hi"), 1_000_000)?.rule).toBe("forwarded");
    });
    test("media types", () => {
        const cfg = only({ media: { types: ["sticker", "audio"] } });
        expect(findViolation(cfg, msg("", { type: "sticker" }), once(""), 1)?.rule).toBe("media");
        expect(findViolation(cfg, msg("", { type: "ptt" }), once(""), 1)?.reason).toContain("voice notes");
        expect(findViolation(cfg, msg("nice", { type: "image" }), once("nice"), 1)).toBeNull();
        expect(mediaKindOf("multi_vcard")).toBe("contact");
    });
    test("mentions, long, caps, emoji", () => {
        expect(findViolation(only({ mentions: { max: 2 } }), msg("hey", { mentions: 3 }), once("hey"), 1)?.rule).toBe("mentions");
        expect(findViolation(only({ long_message: { max_chars: 50 } }), msg("a".repeat(51)), once("x"), 1)?.rule).toBe("long_message");
        expect(findViolation(only({ caps: {} }), msg("BUY NOW BEST OFFER TODAY"), once("x"), 1)?.rule).toBe("caps");
        expect(findViolation(only({ caps: {} }), msg("OK"), once("x"), 1)).toBeNull();
        expect(findViolation(only({ emoji: { max: 3 } }), msg("🔥🔥🔥🔥"), once("x"), 1)?.rule).toBe("emoji");
        expect(capsPercent("Hello World this is fine")).toBeLessThan(20);
        expect(countEmoji("hi 👋🏽 ❤️")).toBe(2);
    });
    test("duplicate — third copy of the same text (limit 2)", () => {
        const cfg = only({ duplicate: { limit: 2, minutes: 10 } });
        let act: Activity | undefined;
        const results = [0, 1, 2].map((i) => {
            act = pushActivity(act, "Join my channel now", i * 60_000, 600_000);
            return findViolation(cfg, msg("join my channel  NOW"), act, i * 60_000)?.rule ?? null;
        });
        expect(results).toEqual([null, null, "duplicate"]);
    });
    test("duplicate ignores short texts", () => {
        const cfg = only({ duplicate: { limit: 1 } });
        let act: Activity | undefined;
        act = pushActivity(act, "ok", 0, 600_000);
        act = pushActivity(act, "ok", 1000, 600_000);
        expect(findViolation(cfg, msg("ok"), act, 1000)).toBeNull();
    });
    test("flood — more than 5 in 10s, old messages drop out", () => {
        const cfg = only({ flood: { max_messages: 5, seconds: 10 } });
        let act: Activity | undefined;
        for (let i = 0; i < 5; i++) act = pushActivity(act, `m${i}`, i * 1000, 600_000);
        expect(findViolation(cfg, msg("m5"), pushActivity(act, "m5", 5000, 600_000), 5000)?.rule).toBe("flood");
        expect(findViolation(cfg, msg("m5"), pushActivity(act, "m5", 30_000, 600_000), 30_000)).toBeNull();
    });
    test("clean message passes everything", () => {
        expect(findViolation(normalizeAutomodConfig({}), msg("Good morning everyone, see you at 10"), once("Good morning everyone, see you at 10"), 1)).toBeNull();
    });
});

describe("whitelist", () => {
    test("matches with or without country code", () => {
        expect(isWhitelisted(["919876543210"], "919876543210@c.us")).toBe(true);
        expect(isWhitelisted(["9876543210"], "919876543210@c.us")).toBe(true);
        expect(isWhitelisted(["9876543211"], "919876543210@c.us")).toBe(false);
    });
});

describe("testAutomod", () => {
    test("times simulates repeats for flood / duplicate", () => {
        const cfg = only({ duplicate: { limit: 2, minutes: 10 } });
        expect(testAutomod(cfg, { text: "buy my stuff now", times: 2 }).violation).toBeNull();
        const r = testAutomod(cfg, { text: "buy my stuff now", times: 5 });
        expect(r.violation?.rule).toBe("duplicate");
        expect(r.sent).toBe(3);
    });
    test("media and forwarded flags", () => {
        expect(testAutomod(only({ media: { types: ["sticker"] } }), { type: "sticker" }).violation?.rule).toBe("media");
        expect(testAutomod(only({ forwarded: {} }), { text: "hi", frequent: true }).violation?.rule).toBe("forwarded");
    });
});
