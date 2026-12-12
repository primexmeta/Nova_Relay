// Pure FAQ conversation engine: (config, session, input) → (messages to send, new session).
// No WhatsApp or DB access, so the live handler and the dashboard preview share it.

import type { FaqConfig, FaqNode } from "./config";

export type MenuItemKind = "question" | "main" | "human" | "end";

export interface MenuItem {
    label: string;
    kind: MenuItemKind;
    nodeId?: string;
}

export interface FaqSession {
    /** node whose children are the current menu; null = main menu */
    node_id: string | null;
    menu: MenuItem[];
    /** id of the poll message carrying `menu` (poll style only) */
    poll_id?: string;
    updated_at: number;
}

export type FaqOutput =
    | { type: "text"; text: string }
    | { type: "menu"; title: string; items: MenuItem[]; style: FaqConfig["menu_style"] };

export type FaqInput = { type: "text"; text: string } | { type: "vote"; label: string };

export type FaqEvent = "welcome" | "answer" | "main_menu" | "human" | "end" | "no_match" | "ignored";

export interface FaqStepResult {
    /** false = the FAQ does not take this message (keyword trigger not matched) */
    handled: boolean;
    event: FaqEvent;
    outputs: FaqOutput[];
    /** null = conversation over */
    session: FaqSession | null;
    /** set when the customer asked for a human */
    pause_hours?: number;
    /** the question that was answered, for logs */
    question?: string;
}

const NUMBER_EMOJI = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟", "1️⃣1️⃣", "1️⃣2️⃣"];

/** lowercase, no emoji / punctuation / extra spaces — "✅ That's all!" ≈ "thats all" */
export const simplify = (s: string): string =>
    s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}\s]/gu, "").replace(/\s+/g, " ").trim();

export const findNode = (nodes: FaqNode[], id: string): FaqNode | null => {
    for (const n of nodes) {
        if (n.id === id) return n;
        const hit = findNode(n.children, id);
        if (hit) return hit;
    }
    return null;
};

/** The menu for a node (null = main menu), with the configured extra options appended. */
export const buildMenu = (cfg: FaqConfig, nodeId: string | null): MenuItem[] => {
    const node = nodeId ? findNode(cfg.questions, nodeId) : null;
    const questions = node ? node.children : cfg.questions;
    const items: MenuItem[] = questions.map((q) => ({ label: q.question, kind: "question", nodeId: q.id }));
    if (nodeId && cfg.main_menu_option.enabled) items.push({ label: cfg.main_menu_option.label, kind: "main" });
    if (cfg.human_option.enabled) items.push({ label: cfg.human_option.label, kind: "human" });
    if (cfg.end_option.enabled) items.push({ label: cfg.end_option.label, kind: "end" });
    // poll options must be unique
    const seen = new Set<string>();
    return items.filter((i) => !seen.has(i.label) && seen.add(i.label));
};

/** Matches a typed number ("2", "2.", "#2", "2️⃣"), the exact option text, or a poll vote. */
export const resolveSelection = (menu: MenuItem[], input: FaqInput): MenuItem | null => {
    if (input.type === "vote") return menu.find((m) => m.label === input.label) ?? null;
    const raw = input.text.trim();
    const emojiIdx = NUMBER_EMOJI.indexOf(raw);
    const n = emojiIdx >= 0 ? emojiIdx + 1 : /^#?\s*(\d{1,2})\s*[.)]?$/.exec(raw)?.[1];
    if (n !== undefined) return menu[Number(n) - 1] ?? null;
    const s = simplify(raw);
    if (!s) return null;
    return menu.find((m) => simplify(m.label) === s) ?? null;
};

export const renderNumberedMenu = (title: string, items: MenuItem[]): string =>
    `${title}\n\n${items.map((m, i) => `${NUMBER_EMOJI[i] ?? `${i + 1}.`} ${m.label}`).join("\n")}\n\n_Reply with a number_`;

const render = (template: string, vars: Record<string, string>) =>
    template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => vars[k] ?? "").replace(/\s+([!?.,])/g, "$1");

const containsWord = (body: string, keywords: string[]) => {
    const b = ` ${simplify(body)} `;
    return keywords.some((k) => simplify(k) && b.includes(` ${simplify(k)} `));
};

export interface StepContext {
    now: number;
    /** customer's WhatsApp name, for {{name}} */
    name?: string;
}

const menuOutput = (cfg: FaqConfig, title: string, items: MenuItem[]): FaqOutput => ({ type: "menu", title, items, style: cfg.menu_style });

const sessionFor = (nodeId: string | null, menu: MenuItem[], now: number): FaqSession => ({ node_id: nodeId, menu, updated_at: now });

/** Advances the FAQ conversation by one customer input. */
export const step = (cfg: FaqConfig, prev: FaqSession | null, input: FaqInput, ctx: StepContext): FaqStepResult => {
    const live = prev && ctx.now - prev.updated_at < cfg.session_timeout_minutes * 60_000 ? prev : null;
    const rootMenu = buildMenu(cfg, null);

    if (!live) {
        if (input.type === "vote") return { handled: false, event: "ignored", outputs: [], session: null };
        if (cfg.trigger === "keywords" && !containsWord(input.text, cfg.trigger_keywords)) {
            return { handled: false, event: "ignored", outputs: [], session: null };
        }
        if (rootMenu.length === 0) return { handled: false, event: "ignored", outputs: [], session: null };
        const outputs: FaqOutput[] = [];
        const welcome = render(cfg.welcome_message, { name: ctx.name ?? "" }).trim();
        if (welcome) outputs.push({ type: "text", text: welcome });
        outputs.push(menuOutput(cfg, cfg.menu_title, rootMenu));
        return { handled: true, event: "welcome", outputs, session: sessionFor(null, rootMenu, ctx.now) };
    }

    const picked = resolveSelection(live.menu, input);

    if (!picked) {
        // a vote for an option we don't know (old poll / deselect) — stay quiet
        if (input.type === "vote") return { handled: true, event: "ignored", outputs: [], session: live };
        return {
            handled: true,
            event: "no_match",
            outputs: [
                ...(cfg.no_match_message.trim() ? [{ type: "text" as const, text: cfg.no_match_message }] : []),
                menuOutput(cfg, cfg.menu_title, live.menu),
            ],
            session: { ...live, updated_at: ctx.now },
        };
    }

    switch (picked.kind) {
        case "human":
            return { handled: true, event: "human", outputs: [{ type: "text", text: cfg.human_option.message }], session: null, pause_hours: cfg.human_option.pause_hours };
        case "end":
            return { handled: true, event: "end", outputs: [{ type: "text", text: cfg.end_option.message }], session: null };
        case "main":
            return { handled: true, event: "main_menu", outputs: [menuOutput(cfg, cfg.menu_title, rootMenu)], session: sessionFor(null, rootMenu, ctx.now) };
        case "question": {
            const node = findNode(cfg.questions, picked.nodeId!);
            if (!node) {
                // config changed under an open session — restart from the main menu
                return { handled: true, event: "main_menu", outputs: [menuOutput(cfg, cfg.menu_title, rootMenu)], session: sessionFor(null, rootMenu, ctx.now) };
            }
            const answer = node.answer.trim() || "…";
            const text = cfg.quote_question ? `*❓ ${node.question}*\n\n${answer}` : answer;
            const nextNode = node.children.length ? node.id : null;
            const nextMenu = buildMenu(cfg, nextNode);
            return {
                handled: true,
                event: "answer",
                question: node.question,
                outputs: [{ type: "text", text }, menuOutput(cfg, cfg.follow_up_message.trim() || cfg.menu_title, nextMenu)],
                session: sessionFor(nextNode, nextMenu, ctx.now),
            };
        }
    }
};
