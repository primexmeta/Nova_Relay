import { getDb } from "../../../../lib/db";

// Votes on polls that campaigns sent (campaign_poll_votes). A vote is matched to its campaign by the poll's message
// id, which the sending log (contacts) or the group sending log (groups) keeps once the poll is sent.

/** Which campaign sent this message, if any. */
async function campaignForMessage(messageId: string): Promise<string | null> {
    const db = getDb();
    const { data: dm } = await db.from("whatsapp_sending_log").select("campaign_id").eq("message_id", messageId).limit(1).maybeSingle();
    if (dm) return (dm as { campaign_id: string }).campaign_id;
    const { data: group } = await db.from("whatsapp_group_sending_log").select("campaign_id").eq("message_id", messageId).limit(1).maybeSingle();
    return group ? (group as { campaign_id: string }).campaign_id : null;
}

/**
 * Store a vote when the poll came from a campaign; returns whether it did. A changed vote replaces the earlier one;
 * an empty list means the voter took their vote back.
 */
export async function recordCampaignPollVote(messageId: string, chatId: string, voter: string, options: string[]): Promise<boolean> {
    if (!messageId || !voter) return false;
    const campaignId = await campaignForMessage(messageId);
    if (!campaignId) return false;
    const { error } = await getDb()
        .from("campaign_poll_votes")
        .upsert(
            { campaign_id: campaignId, message_id: messageId, chat_id: chatId, voter, options, updated_at: new Date().toISOString() },
            { onConflict: "message_id,voter" },
        );
    if (error) throw new Error(error.message);
    return true;
}

export interface PollResults {
    question: string | null;
    allow_multiple: boolean;
    /** in the poll's own order, then any option no longer in the template */
    options: { name: string; votes: number }[];
    /** people with at least one option picked */
    voters: number;
    recent: { voter: string; chat_id: string; options: string[]; updated_at: string }[];
}

/** Totals for one campaign's poll; null when the campaign's template is not a poll and nobody voted. */
export async function getCampaignPollResults(campaignId: string): Promise<PollResults | null> {
    const db = getDb();
    const { data: campaign } = await db.from("whatsapp_campaigns").select("template_id").eq("id", campaignId).maybeSingle();
    const templateId = (campaign as { template_id: string | null } | null)?.template_id ?? null;
    const { data: template } = templateId
        ? await db.from("whatsapp_templates").select("message_type, payload").eq("id", templateId).maybeSingle()
        : { data: null };
    const t = template as { message_type: string | null; payload: { question?: string; options?: string[]; allow_multiple?: boolean } | null } | null;
    const { data: rows } = await db
        .from("campaign_poll_votes")
        .select("voter, chat_id, options, updated_at")
        .eq("campaign_id", campaignId)
        .order("updated_at", { ascending: false });
    const votes = ((rows ?? []) as { voter: string; chat_id: string; options: unknown; updated_at: string }[]).map((r) => ({
        ...r,
        options: Array.isArray(r.options) ? (r.options as unknown[]).map(String) : [],
    }));
    const isPoll = t?.message_type === "poll";
    if (!isPoll && votes.length === 0) return null;

    const counts = new Map<string, number>();
    for (const name of (isPoll ? t?.payload?.options : null) ?? []) counts.set(name, 0);
    let voters = 0;
    for (const v of votes) {
        if (v.options.length) voters++;
        for (const o of v.options) counts.set(o, (counts.get(o) ?? 0) + 1);
    }
    return {
        question: (isPoll ? t?.payload?.question : null) ?? null,
        allow_multiple: !!(isPoll && t?.payload?.allow_multiple),
        options: [...counts].map(([name, n]) => ({ name, votes: n })),
        voters,
        recent: votes.filter((v) => v.options.length).slice(0, 50),
    };
}
