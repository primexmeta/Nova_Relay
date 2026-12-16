import { Router } from "express";
import type { Request, Response } from "express";
import { requireAuth } from "../../config/src/jwt";
import { sendError } from "../../config/src/scopes";
import { sendResult, isServiceError } from "../../config/src/apiResult";
import { aiLimit } from "../../config/src/rateLimit";
import { isCardKey, listAutomationCards, getAutomationCard, saveAutomationCard, setAutomationCardEnabled } from "../../data/src/automation/cards";
import { getAutomationMasterSettings, saveAutomationMasterSettings } from "../../data/src/automation/masterSettings";
import { listDripEnrollments, stopDripEnrollment, listUnansweredFaqQuestions } from "../../data/src/automation/lists";
import {
    getAutomationStatus,
    previewCard,
    testModerationCard,
    moderationStatusCard,
    sendScheduledNow,
    postEngagementNow,
    endGiveawayNowCard,
    rerollGiveawayCard,
    getInviteLeaderboard,
    resetInviteCounts,
    getCommandSubmissions,
    generateFlowDraft,
} from "../../data/src/automation/cardActions";

// /v1/automations: the 21 cards (list, get, save, on/off), master settings, previews, tests and the "now" buttons.
// Card keys use underscores (prompt_based); the older preview routes use hyphens (/prompt-based/preview).
// Specific paths are registered before /:key, and /:key only accepts catalog keys, so "status" and
// "settings" can never be read as a card.

const router = Router();

const limitFrom = (req: Request, res: Response, fallback: number, max = 500): number | null => {
    const raw = req.query.limit;
    const n = raw === undefined ? fallback : Number(raw);
    if (!Number.isInteger(n) || n < 1 || n > max) {
        sendError(res, 400, "invalid_input", `limit must be a whole number from 1 to ${max}`);
        return null;
    }
    return n;
};

const statusFrom = (req: Request): string | undefined => (typeof req.query.status === "string" && req.query.status ? req.query.status : undefined);

// ─── Cards ────────────────────────────────────────────────────────────────────

/** GET /automations: all 21 cards with enabled, channel, updated_at. */
router.get("/", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await listAutomationCards());
});

/** GET /automations/status: worker, WhatsApp and AI status, plus every card's on/off. */
router.get("/status", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getAutomationStatus());
});

// ─── Master settings ──────────────────────────────────────────────────────────

/** GET /automations/settings: AI replies on, conditional flows on, AI reply delay. */
router.get("/settings", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getAutomationMasterSettings());
});

/** PUT /automations/settings  Body: { ai_enabled?, conditional_enabled?, ai_reply_delay_seconds? } */
router.put("/settings", requireAuth("write"), async (req: Request, res: Response) => {
    const { ai_enabled, conditional_enabled, ai_reply_delay_seconds } = req.body ?? {};
    sendResult(res, await saveAutomationMasterSettings({ ai_enabled, conditional_enabled, ai_reply_delay_seconds }));
});

// ─── Lists owned by a card ────────────────────────────────────────────────────

/** GET /automations/faq/unanswered?limit= : questions the FAQ menu could not match, most asked first. */
router.get("/faq/unanswered", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res, 10);
    if (limit === null) return;
    sendResult(res, await listUnansweredFaqQuestions(limit));
});

/** GET /automations/drip/enrollments?status=&limit= */
router.get("/drip/enrollments", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res, 50);
    if (limit === null) return;
    sendResult(res, await listDripEnrollments({ limit, status: statusFrom(req) }));
});

/** POST /automations/drip/enrollments/:id/stop */
router.post("/drip/enrollments/:id/stop", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await stopDripEnrollment(String(req.params.id)));
});

// ─── AI builder ───────────────────────────────────────────────────────────────

/**
 * POST /automations/ai-builder/generate  Body: { prompt, current? }
 * Turns a plain-English request into a validated flow (or edits `current`). Nothing is saved. Costs AI.
 */
router.post("/ai-builder/generate", aiLimit, requireAuth("write"), async (req: Request, res: Response) => {
    const result = await generateFlowDraft(req.body?.prompt, req.body?.current);
    if (isServiceError(result) && result.error === "generation_failed") {
        res.status(422).json({ error: result.error, message: result.message, usage: result.usage });
        return;
    }
    sendResult(res, result);
});

// ─── Previews (nothing is sent) ───────────────────────────────────────────────

/** POST /automations/prompt-based/preview  Body: { config, conversation: [{ from, text }], test_number? }. Costs AI. */
router.post("/prompt-based/preview", aiLimit, requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("prompt_based", req.body ?? {}));
});

/** POST /automations/faq/preview  Body: { config, session, input: { type: "text", text } | { type: "vote", label }, test_number? } */
router.post("/faq/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("faq", req.body ?? {}));
});

/** POST /automations/commands/preview  Body: { config, session, text, as_admin?, in_group? } */
router.post("/commands/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("command_based", req.body ?? {}));
});

/** POST /automations/invite-tracker/preview  Body: { config }: messages with sample data. */
router.post("/invite-tracker/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("invite_tracker", req.body ?? {}));
});

/** POST /automations/scheduled-actions/preview  Body: { config }: next run times. */
router.post("/scheduled-actions/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("scheduled_actions", req.body ?? {}));
});

/** POST /automations/giveaway/preview  Body: { config }: status, entries, winners, rendered messages. */
router.post("/giveaway/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("giveaway", req.body ?? {}));
});

/** POST /automations/engagement/preview  Body: { config, channel? }: next runs, sample post, boards. */
router.post("/engagement/preview", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await previewCard("quiz_poll_challenge", req.body ?? {}));
});

// ─── Invite tracker ───────────────────────────────────────────────────────────

/** GET /automations/invite-tracker/leaderboard: live counts per group. */
router.get("/invite-tracker/leaderboard", requireAuth("read"), async (_req: Request, res: Response) => {
    sendResult(res, await getInviteLeaderboard());
});

/** POST /automations/invite-tracker/reset  Body: { group_id }. Deletes that group's counts. */
router.post("/invite-tracker/reset", requireAuth("admin"), async (req: Request, res: Response) => {
    sendResult(res, await resetInviteCounts(req.body?.group_id));
});

// ─── Sends now ────────────────────────────────────────────────────────────────

/** POST /automations/scheduled-actions/send-now  Body: { config?, item_id }. Really sends on WhatsApp. */
router.post("/scheduled-actions/send-now", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await sendScheduledNow(req.body?.config, String(req.body?.item_id ?? "")));
});

/** POST /automations/giveaway/end-now  Body: { config?, id }. Draws winners now and announces them. */
router.post("/giveaway/end-now", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await endGiveawayNowCard(req.body?.config, String(req.body?.id ?? "")));
});

/** POST /automations/giveaway/reroll  Body: { config?, id }. Picks one extra winner and announces it. */
router.post("/giveaway/reroll", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await rerollGiveawayCard(req.body?.config, String(req.body?.id ?? "")));
});

/** POST /automations/engagement/post-now  Body: { config?, id, channel? }. Really posts in the groups. */
router.post("/engagement/post-now", requireAuth("write"), async (req: Request, res: Response) => {
    sendResult(res, await postEngagementNow(req.body?.config, String(req.body?.id ?? ""), req.body?.channel));
});

// ─── Moderation ───────────────────────────────────────────────────────────────

/** POST /automations/moderation/test  Body: { config?, text }. Would this be removed? Nothing is deleted. May cost AI. */
router.post("/moderation/test", aiLimit, requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await testModerationCard("hate_speech_prevention", req.body?.config, { text: req.body?.text }));
});

/** POST /automations/moderation/status  Body: { config? }. Is the bot admin in each group, is AI available. */
router.post("/moderation/status", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await moderationStatusCard("hate_speech_prevention", req.body?.config));
});

/**
 * POST /automations/automod/test  Body: { config?, text?, type?, forwarded?, frequent?, times? }
 * Would this be acted on? Nothing is deleted. `times` repeats the message, to try the flood and duplicate rules.
 */
router.post("/automod/test", requireAuth("read"), async (req: Request, res: Response) => {
    const { config, ...input } = req.body ?? {};
    sendResult(res, await testModerationCard("automod", config, input));
});

/** POST /automations/automod/status  Body: { config? }. Is the bot admin in each selected group. */
router.post("/automod/status", requireAuth("read"), async (req: Request, res: Response) => {
    sendResult(res, await moderationStatusCard("automod", req.body?.config));
});

// ─── Command based ────────────────────────────────────────────────────────────

/** GET /automations/commands/submissions?limit= : data collected by command flows, newest first. */
router.get("/commands/submissions", requireAuth("read"), async (req: Request, res: Response) => {
    const limit = limitFrom(req, res, 200, 1000);
    if (limit === null) return;
    sendResult(res, await getCommandSubmissions(limit));
});

// ─── One card (keep these last) ───────────────────────────────────────────────

const cardKey = (req: Request, res: Response): string | null => {
    const key = String(req.params.key);
    if (!isCardKey(key)) {
        sendError(res, 404, "not_found", `No automation card "${key}"`);
        return null;
    }
    return key;
};

const channelFrom = (req: Request, res: Response): "web" | undefined | null => {
    const ch = req.body?.channel;
    if (ch === undefined || ch === null) return undefined;
    if (ch !== "web") {
        sendError(res, 400, "invalid_input", "channel must be \"web\"");
        return null;
    }
    return ch;
};

/** GET /automations/:key: the card's config (defaults filled in), enabled, channel. */
router.get("/:key", requireAuth("read"), async (req: Request, res: Response) => {
    const key = cardKey(req, res);
    if (!key) return;
    sendResult(res, await getAutomationCard(key));
});

/** PUT /automations/:key  Body: { config, enabled?, channel? }. Same checks as the dashboard editor. */
router.put("/:key", requireAuth("write"), async (req: Request, res: Response) => {
    const key = cardKey(req, res);
    if (!key) return;
    const channel = channelFrom(req, res);
    if (channel === null) return;
    const enabled = req.body?.enabled;
    if (enabled !== undefined && typeof enabled !== "boolean") return sendError(res, 400, "invalid_input", "enabled must be true or false");
    if (req.body?.config === undefined) return sendError(res, 400, "invalid_input", "config is required");
    sendResult(res, await saveAutomationCard(key, req.body.config, enabled, channel));
});

/** POST /automations/:key/enabled  Body: { enabled, channel? }. Switching a card on makes the bot act on WhatsApp. */
router.post("/:key/enabled", requireAuth("write"), async (req: Request, res: Response) => {
    const key = cardKey(req, res);
    if (!key) return;
    const channel = channelFrom(req, res);
    if (channel === null) return;
    if (typeof req.body?.enabled !== "boolean") return sendError(res, 400, "invalid_input", "enabled must be true or false");
    sendResult(res, await setAutomationCardEnabled(key, req.body.enabled, channel));
});

export default router;
