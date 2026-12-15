import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { defineTool } from "../helpers";
import { CARD_KEYS, listAutomationCards, getAutomationCard, saveAutomationCard, setAutomationCardEnabled } from "../../../data/src/automation/cards";
import { getAutomationMasterSettings, saveAutomationMasterSettings } from "../../../data/src/automation/masterSettings";
import { listFlows, createFlow, updateFlow, deleteFlow } from "../../../data/src/automation/flows";
import { listDripEnrollments, stopDripEnrollment, listUnansweredFaqQuestions, DRIP_STATUSES } from "../../../data/src/automation/lists";
import {
    PREVIEW_KEYS,
    MODERATION_KEYS,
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
} from "../../../data/src/automation/cardActions";

// Automation server: the 21 cards, master switches, conditional flows, previews and the "now" buttons.
// Every tool calls the same service function as the dashboard and /v1/automations.
// Card keys use underscores (prompt_based); the old REST preview paths use hyphens.
// The old ai_prompt_config tools (automation_get_prompt_config, automation_update_prompt_config) are removed (D13):
// the prompt card lives in `automations`, use automation_get_config / automation_save_config with key "prompt_based".

const cardKey = z.enum(CARD_KEYS as [string, ...string[]]).describe("Card key, e.g. prompt_based, faq, lead_capture");
const configArg = z.record(z.string(), z.any()).optional().describe("Unsaved config to use instead of the saved one");
const platform = z.enum(["whatsapp"]).optional().describe("Always whatsapp; kept for older clients");

const flowStep = z.object({
    id: z.string(),
    message: z.string(),
    options: z.array(z.object({ match: z.array(z.string()), next_step: z.string().nullable() })).default([]),
    fallback_step: z.string().nullable().default(null),
});

const flowFields = {
    name: z.string().optional(),
    description: z.string().nullable().optional(),
    is_active: z.boolean().optional(),
    trigger_keywords: z.array(z.string()).optional(),
    steps: z.array(flowStep).optional(),
};

type FlowArgs = { id?: string; name?: string; description?: string | null; is_active?: boolean; trigger_keywords?: string[]; steps?: z.infer<typeof flowStep>[] };

const saveFlow = ({ id, ...fields }: FlowArgs) => (id ? updateFlow(id, fields) : createFlow(fields));

export const registerAutomationTools = (server: McpServer): void => {
    // ─── Status and cards ─────────────────────────────────────────────────────
    defineTool(server, {
        name: "automation_get_status",
        description: "Worker, WhatsApp and AI status, plus every card's on/off state.",
        scope: "read",
        inputSchema: {},
        handler: () => getAutomationStatus(),
    });

    defineTool(server, {
        name: "automation_list",
        description: "All 21 automation cards: key, title, enabled, channel, last updated.",
        scope: "read",
        inputSchema: {},
        handler: () => listAutomationCards(),
    });

    defineTool(server, {
        name: "automation_get_config",
        description: "One card's config (defaults filled in), enabled and channel. conditions_based returns its flows.",
        scope: "read",
        inputSchema: { key: cardKey },
        handler: ({ key }) => getAutomationCard(key),
    });

    defineTool(server, {
        name: "automation_save_config",
        description:
            "Save a card's whole config with the same checks as the dashboard editor. Read it first with automation_get_config and send it back changed. " +
            "Leave enabled out to keep the card's on/off state. Not for conditions_based (use automation_save_flow).",
        scope: "write",
        inputSchema: {
            key: cardKey,
            config: z.record(z.string(), z.any()),
            enabled: z.boolean().optional(),
        },
        handler: ({ key, config, enabled }) => saveAutomationCard(key, config, enabled),
    });

    defineTool(server, {
        name: "automation_set_enabled",
        description: "Switch a card on or off. When on, the bot starts acting on WhatsApp by itself.",
        scope: "write",
        sends: true,
        inputSchema: { key: cardKey, enabled: z.boolean() },
        handler: ({ key, enabled }) => setAutomationCardEnabled(key, enabled),
    });

    // ─── Previews and tests (nothing is sent) ─────────────────────────────────
    defineTool(server, {
        name: "automation_preview",
        description:
            "Preview a card on sample input; nothing is sent. Uses the saved config unless config is given. " +
            "prompt_based needs conversation (calls the AI model, costs money); faq needs input; command_based needs text. " +
            "invite_tracker, scheduled_actions, giveaway and quiz_poll_challenge need nothing else.",
        scope: "read",
        inputSchema: {
            key: z.enum(PREVIEW_KEYS),
            config: configArg,
            conversation: z.array(z.object({ from: z.enum(["customer", "business"]), text: z.string() })).max(50).optional(),
            session: z.any().optional().describe("faq / command_based: the session returned by the previous step"),
            input: z.union([
                z.object({ type: z.literal("text"), text: z.string() }),
                z.object({ type: z.literal("vote"), label: z.string() }),
            ]).optional(),
            text: z.string().max(2000).optional(),
            as_admin: z.boolean().optional(),
            in_group: z.boolean().optional(),
            test_number: z.string().optional(),
        },
        handler: ({ key, ...rest }) => previewCard(key, rest),
    });

    defineTool(server, {
        name: "automation_test_moderation",
        description:
            "Would automod or hate-speech moderation act on this message? Nothing is deleted. hate_speech_prevention may call the AI model.",
        scope: "read",
        inputSchema: {
            key: z.enum(MODERATION_KEYS),
            config: configArg,
            text: z.string().max(4000).optional(),
            type: z.string().optional().describe("automod: message type, e.g. chat, image, video, sticker"),
            forwarded: z.boolean().optional(),
            frequent: z.boolean().optional(),
            times: z.number().int().min(1).max(50).optional().describe("automod: send the same message this many times (flood / duplicate rules)"),
        },
        handler: ({ key, config, ...input }) => testModerationCard(key, config, input),
    });

    defineTool(server, {
        name: "automation_get_moderation_status",
        description: "Is the bot an admin in each group automod or hate-speech moderation watches.",
        scope: "read",
        inputSchema: { key: z.enum(MODERATION_KEYS), config: configArg },
        handler: ({ key, config }) => moderationStatusCard(key, config),
    });

    // ─── Sends now ────────────────────────────────────────────────────────────
    defineTool(server, {
        name: "automation_send_scheduled_now",
        description: "Send one scheduled message to its numbers and groups right now. Uses the saved config unless config is given.",
        scope: "write",
        sends: true,
        inputSchema: { item_id: z.string(), config: configArg },
        handler: ({ item_id, config }) => sendScheduledNow(config, item_id),
    });

    defineTool(server, {
        name: "automation_post_engagement_now",
        description: "Post a quiz, poll or daily challenge in its groups right now.",
        scope: "write",
        sends: true,
        inputSchema: { id: z.string(), config: configArg },
        handler: ({ id, config }) => postEngagementNow(config, id),
    });

    defineTool(server, {
        name: "automation_end_giveaway_now",
        description: "End a giveaway now: draw the winners and announce them in the groups.",
        scope: "write",
        sends: true,
        inputSchema: { id: z.string(), config: configArg },
        handler: ({ id, config }) => endGiveawayNowCard(config, id),
    });

    defineTool(server, {
        name: "automation_reroll_giveaway",
        description: "Pick one more giveaway winner and announce it.",
        scope: "write",
        sends: true,
        inputSchema: { id: z.string(), config: configArg },
        handler: ({ id, config }) => rerollGiveawayCard(config, id),
    });

    // ─── Lists owned by cards ─────────────────────────────────────────────────
    defineTool(server, {
        name: "automation_get_invite_leaderboard",
        description: "Invite tracker leaderboard per group.",
        scope: "read",
        inputSchema: {},
        handler: () => getInviteLeaderboard(),
    });

    defineTool(server, {
        name: "automation_reset_invite_counts",
        description: "Delete one group's invite counts.",
        scope: "admin",
        destructive: true,
        inputSchema: { group_id: z.string().describe("WhatsApp group id, ends with @g.us") },
        handler: ({ group_id }) => resetInviteCounts(group_id),
    });

    defineTool(server, {
        name: "automation_list_unanswered_faq",
        description: "Questions the FAQ menu could not match, most asked first.",
        scope: "read",
        inputSchema: { limit: z.number().int().min(1).max(500).optional() },
        handler: ({ limit }) => listUnansweredFaqQuestions(limit ?? 10),
    });

    defineTool(server, {
        name: "automation_list_command_submissions",
        description: "Answers collected by command flows, newest first.",
        scope: "read",
        inputSchema: { limit: z.number().int().min(1).max(1000).optional() },
        handler: ({ limit }) => getCommandSubmissions(limit ?? 200),
    });

    defineTool(server, {
        name: "automation_list_drip_enrollments",
        description: "Contacts in the drip sequence, most recently enrolled first.",
        scope: "read",
        inputSchema: { status: z.enum(DRIP_STATUSES).optional(), limit: z.number().int().min(1).max(500).optional() },
        handler: ({ status, limit }) => listDripEnrollments({ status, limit }),
    });

    defineTool(server, {
        name: "automation_stop_drip_enrollment",
        description: "Stop the drip sequence for one enrollment.",
        scope: "write",
        inputSchema: { id: z.string() },
        handler: ({ id }) => stopDripEnrollment(id),
    });

    // ─── Conditional flows ────────────────────────────────────────────────────
    defineTool(server, {
        name: "automation_list_flows",
        description: "Conditional (keyword-triggered) flows, newest first.",
        scope: "read",
        inputSchema: { platform },
        handler: () => listFlows(),
    });

    defineTool(server, {
        name: "automation_save_flow",
        description: "Create a flow (name required) or, with id, change only the fields given.",
        scope: "write",
        inputSchema: { id: z.string().optional(), ...flowFields },
        handler: (args) => saveFlow(args),
    });

    // old name, kept for one release (F28)
    defineTool(server, {
        name: "automation_upsert_flow",
        description: "Old name of automation_save_flow.",
        scope: "write",
        hidden: true,
        inputSchema: { platform, id: z.string().optional(), ...flowFields },
        handler: ({ platform: _p, ...args }) => saveFlow(args),
    });

    defineTool(server, {
        name: "automation_delete_flow",
        description: "Delete a conditional flow.",
        scope: "admin",
        destructive: true,
        inputSchema: { id: z.string() },
        handler: ({ id }) => deleteFlow(id),
    });

    defineTool(server, {
        name: "automation_generate_flow",
        description: "AI draft of a conditional flow from a plain-English request (or an edit of current). Saves nothing; save it with automation_save_flow. Calls the AI model.",
        scope: "read",
        inputSchema: { prompt: z.string().min(3).max(2000), current: z.record(z.string(), z.any()).optional() },
        handler: ({ prompt, current }) => generateFlowDraft(prompt, current),
    });

    // ─── Master switches ──────────────────────────────────────────────────────
    defineTool(server, {
        name: "automation_get_settings",
        description: "Master switches: AI replies on, conditional flows on, AI reply delay in seconds.",
        scope: "read",
        inputSchema: { platform },
        handler: () => getAutomationMasterSettings(),
    });

    defineTool(server, {
        name: "automation_update_settings",
        description: "Change the master switches. Only the fields given change.",
        scope: "write",
        inputSchema: {
            platform,
            ai_enabled: z.boolean().optional(),
            conditional_enabled: z.boolean().optional(),
            ai_reply_delay_seconds: z.number().int().min(0).max(3600).optional(),
        },
        handler: ({ platform: _p, ...patch }) => saveAutomationMasterSettings(patch),
    });
};
