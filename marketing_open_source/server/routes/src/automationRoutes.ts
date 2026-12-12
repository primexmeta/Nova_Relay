import { Router } from "express";
import type { Request, Response } from "express";
import { authenticateJWT, env, getIsClientReady, getWhatsAppClient, log } from "../../config";
import { loadPromptAutomation, previewPromptAutomation } from "../../automations/prompt-based";
import { loadFaqAutomation, previewFaq } from "../../automations/faq";
import { generateFlow } from "../../automations/ai-builder";
import { getLeaderboards, previewInviteMessages, resetGroupInvites } from "../../automations/invite-tracker";
import { previewScheduledActions, sendScheduledItemNow } from "../../automations/scheduled-actions";
import { endGiveawayNow, previewGiveaways, rerollGiveaway } from "../../automations/giveaway";
import { postActivityNow, previewEngagement } from "../../automations/engagement";
import { moderationGroupStatus, testModeration } from "../../automations/moderation";
import { automodGroupStatus, testAutomod } from "../../automations/automod";
import { listSubmissions, loadCommands, previewCommand } from "../../automations/commands";
import { loadEngagement } from "../../automations/engagement";
import { channelUnavailableMessage, getPhoneInfo, isMetaConfigValid, loadMetaConfig, normalizeMetaConfig, senderForChannel, isChannel } from "../../channels";

// Worker side of the web ↔ worker automation interface (all under /v1/automations).
// Config itself is saved by the dashboard into the `automations` table; these
// endpoints cover what only the worker can do: status and running/previewing logic.

const router = Router();

/**
 * GET /automations/status
 * Whether the worker can actually run automations right now.
 */
router.get("/status", authenticateJWT, async (_req: Request, res: Response) => {
    const [prompt, faq, commands, engagement, meta] = await Promise.all([
        loadPromptAutomation(), loadFaqAutomation(), loadCommands(), loadEngagement(), loadMetaConfig(true),
    ]);
    const card = (a: { enabled: boolean; channel: string }) => ({ enabled: a.enabled, channel: a.channel });
    res.json({
        worker: "online",
        whatsapp_ready: getIsClientReady(),
        meta_configured: isMetaConfigValid(meta),
        ai_configured: !!env.anthropicApiKey,
        model: env.anthropicModel,
        automations: { prompt_based: card(prompt), faq: card(faq), command_based: card(commands), quiz_poll_challenge: card(engagement) },
    });
});

/**
 * POST /automations/ai-builder/generate
 * Body: { prompt, current? } — turns a plain-English request into a validated conversation flow
 * (or edits `current`). Nothing is saved here; the dashboard applies the proposal.
 */
router.post("/ai-builder/generate", authenticateJWT, async (req: Request, res: Response) => {
    const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
    if (prompt.length < 3 || prompt.length > 2000) {
        res.status(400).json({ error: "Describe the flow in 3–2000 characters" });
        return;
    }
    const result = await generateFlow(prompt, req.body?.current ?? undefined);
    if (!result.ok) {
        res.status(422).json({ error: result.error, usage: { input_tokens: result.inputTokens, output_tokens: result.outputTokens, cost_usd: result.costUsd } });
        return;
    }
    res.json({ proposal: result.proposal, usage: { input_tokens: result.inputTokens, output_tokens: result.outputTokens, cost_usd: result.costUsd } });
});

/**
 * POST /automations/meta/test
 * Body: { config? } — checks the (unsaved) Meta connection by reading the phone number from the Graph API.
 */
router.post("/meta/test", authenticateJWT, async (req: Request, res: Response) => {
    const cfg = req.body?.config ? normalizeMetaConfig(req.body.config) : await loadMetaConfig(true);
    if (!isMetaConfigValid(cfg)) {
        res.status(400).json({ error: "Phone number id and access token are required" });
        return;
    }
    try {
        const info = await getPhoneInfo(cfg);
        res.json({ ok: true, phone: info.display_phone_number ?? null, verified_name: info.verified_name ?? null, quality_rating: info.quality_rating ?? null });
    } catch (error) {
        res.status(400).json({ ok: false, error: error instanceof Error ? error.message : String(error) });
    }
});

/**
 * POST /automations/prompt-based/preview
 * Body: { config, conversation: [{ from: "customer" | "business", text }], test_number? }
 * Runs the exact live decision + prompt against an unsaved config. Sends nothing.
 */
router.post("/prompt-based/preview", authenticateJWT, async (req: Request, res: Response) => {
    const { config, conversation, test_number } = req.body ?? {};
    if (!Array.isArray(conversation) || conversation.length === 0) {
        res.status(400).json({ error: "conversation must be a non-empty array" });
        return;
    }
    try {
        res.json(await previewPromptAutomation({ config, conversation, test_number }));
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        log.error(`[Automations] Preview failed: ${message}`);
        res.status(500).json({ error: message });
    }
});

/**
 * POST /automations/faq/preview
 * Body: { config, session, input: { type: "text", text } | { type: "vote", label }, test_number? }
 * One step of the FAQ conversation against an unsaved config. Stateless — the
 * dashboard sends back the `session` it got from the previous step. Sends nothing.
 */
router.post("/faq/preview", authenticateJWT, (req: Request, res: Response) => {
    const { config, session, input, test_number } = req.body ?? {};
    const validInput =
        (input?.type === "text" && typeof input.text === "string") ||
        (input?.type === "vote" && typeof input.label === "string");
    if (!validInput) {
        res.status(400).json({ error: "input must be { type: 'text', text } or { type: 'vote', label }" });
        return;
    }
    res.json(previewFaq({ config, session: session ?? null, input, test_number }));
});

const fail = (res: Response, error: unknown, status = 500) => {
    const message = error instanceof Error ? error.message : String(error);
    log.error(`[Automations] ${message}`);
    res.status(status).json({ error: message });
};

// ─── Invite Tracker ───────────────────────────────────────────────────────────

/** GET /automations/invite-tracker/leaderboard — live counts per group. */
router.get("/invite-tracker/leaderboard", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        res.json({ groups: await getLeaderboards(client) });
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/invite-tracker/reset  Body: { group_id } */
router.post("/invite-tracker/reset", authenticateJWT, async (req: Request, res: Response) => {
    const groupId = req.body?.group_id;
    if (typeof groupId !== "string" || !groupId.endsWith("@g.us")) {
        res.status(400).json({ error: "group_id must be a WhatsApp group id" });
        return;
    }
    try {
        await resetGroupInvites(groupId);
        res.json({ success: true });
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/invite-tracker/preview  Body: { config } — messages with sample data. */
router.post("/invite-tracker/preview", authenticateJWT, (req: Request, res: Response) => {
    res.json(previewInviteMessages(req.body?.config));
});

// ─── Scheduled actions ────────────────────────────────────────────────────────

/** POST /automations/scheduled-actions/preview  Body: { config } — next run times, nothing is sent. */
router.post("/scheduled-actions/preview", authenticateJWT, async (req: Request, res: Response) => {
    try {
        res.json(await previewScheduledActions(req.body?.config));
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/scheduled-actions/send-now  Body: { config, item_id } — really sends on WhatsApp. */
router.post("/scheduled-actions/send-now", authenticateJWT, async (req: Request, res: Response) => {
    const client = getIsClientReady() ? getWhatsAppClient() : null;
    if (!client) {
        res.status(503).json({ error: "WhatsApp is not connected" });
        return;
    }
    try {
        res.json(await sendScheduledItemNow(client, req.body?.config, String(req.body?.item_id ?? "")));
    } catch (error) {
        fail(res, error, 400);
    }
});

/** Runs `fn` with the connected WhatsApp client, or answers 503. */
const withClient = (fn: (client: NonNullable<ReturnType<typeof getWhatsAppClient>>, req: Request) => Promise<unknown>) =>
    async (req: Request, res: Response) => {
        const client = getIsClientReady() ? getWhatsAppClient() : null;
        if (!client) {
            res.status(503).json({ error: "WhatsApp is not connected" });
            return;
        }
        try {
            res.json(await fn(client, req));
        } catch (error) {
            fail(res, error, 400);
        }
    };

// ─── Giveaway ─────────────────────────────────────────────────────────────────

/** POST /automations/giveaway/preview  Body: { config } — status, live entries, winners, rendered messages. */
router.post("/giveaway/preview", authenticateJWT, async (req: Request, res: Response) => {
    try {
        res.json(await previewGiveaways(req.body?.config));
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/giveaway/end-now  Body: { config, id } — draw winners now (really announces). */
router.post("/giveaway/end-now", authenticateJWT, withClient((client, req) => endGiveawayNow(client, req.body?.config, String(req.body?.id ?? ""))));

/** POST /automations/giveaway/reroll  Body: { config, id } — pick one extra winner (really announces). */
router.post("/giveaway/reroll", authenticateJWT, withClient((client, req) => rerollGiveaway(client, req.body?.config, String(req.body?.id ?? ""))));

// ─── Quiz, Poll & Daily Challenge ─────────────────────────────────────────────

/** POST /automations/engagement/preview  Body: { config, channel? } — next runs, sample post, live boards. */
router.post("/engagement/preview", authenticateJWT, async (req: Request, res: Response) => {
    try {
        res.json(await previewEngagement(req.body?.config, isChannel(req.body?.channel) ? req.body.channel : undefined));
    } catch (error) {
        fail(res, error);
    }
});

/**
 * POST /automations/engagement/post-now  Body: { config, id, channel? }
 * Really posts: in the activity's groups (web) or to every contact in the 24h window (Meta).
 */
router.post("/engagement/post-now", authenticateJWT, async (req: Request, res: Response) => {
    const channel = isChannel(req.body?.channel) ? req.body.channel : (await loadEngagement()).channel;
    const sender = await senderForChannel(channel);
    if (!sender) {
        res.status(503).json({ error: channelUnavailableMessage(channel) });
        return;
    }
    try {
        res.json(await postActivityNow(sender, req.body?.config, String(req.body?.id ?? "")));
    } catch (error) {
        fail(res, error, 400);
    }
});

// ─── Hate speech & violence prevention ────────────────────────────────────────

/** POST /automations/moderation/test  Body: { config, text } — would this be removed? Nothing is deleted. */
router.post("/moderation/test", authenticateJWT, async (req: Request, res: Response) => {
    const text = req.body?.text;
    if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "text is required" });
        return;
    }
    try {
        res.json(await testModeration(req.body?.config, text.slice(0, 4000)));
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/moderation/status  Body: { config } — is the bot admin in each group, is AI available. */
router.post("/moderation/status", authenticateJWT, async (req: Request, res: Response) => {
    try {
        res.json(await moderationGroupStatus(getIsClientReady() ? getWhatsAppClient() : null, req.body?.config));
    } catch (error) {
        fail(res, error);
    }
});

// ─── Automod in groups ────────────────────────────────────────────────────────

/**
 * POST /automations/automod/test
 * Body: { config, text?, type?, forwarded?, frequent?, times? } — would this be acted on? Nothing is deleted.
 * `times` sends the same message that many times in a row, to try the flood / duplicate rules.
 */
router.post("/automod/test", authenticateJWT, (req: Request, res: Response) => {
    const { config, ...input } = req.body ?? {};
    if (!String(input.text ?? "").trim() && (!input.type || input.type === "chat")) {
        res.status(400).json({ error: "text or a media type is required" });
        return;
    }
    try {
        res.json(testAutomod(config, input));
    } catch (error) {
        fail(res, error);
    }
});

/** POST /automations/automod/status  Body: { config } — is the bot admin in each selected group. */
router.post("/automod/status", authenticateJWT, async (req: Request, res: Response) => {
    try {
        res.json(await automodGroupStatus(getIsClientReady() ? getWhatsAppClient() : null, req.body?.config));
    } catch (error) {
        fail(res, error);
    }
});

// ─── Command based ────────────────────────────────────────────────────────────

/**
 * POST /automations/commands/preview
 * Body: { config, session, text, as_admin?, in_group? } — one chat step, stateless
 * (the dashboard sends back the session it got). Nothing is sent, saved or posted.
 */
router.post("/commands/preview", authenticateJWT, (req: Request, res: Response) => {
    const { config, session, text, as_admin, in_group } = req.body ?? {};
    if (typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "text is required" });
        return;
    }
    res.json(previewCommand({ config, session: session ?? null, text: text.slice(0, 2000), as_admin, in_group }));
});

/** GET /automations/commands/submissions — data collected by command flows (newest first). */
router.get("/commands/submissions", authenticateJWT, async (_req: Request, res: Response) => {
    try {
        res.json({ submissions: await listSubmissions() });
    } catch (error) {
        fail(res, error);
    }
});

export default router;
