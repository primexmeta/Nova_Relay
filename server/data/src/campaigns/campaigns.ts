import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";
import { optedOutDigits, phoneDigits } from "../optOuts/optOuts";

// Campaigns (whatsapp_campaigns) and their sending log. A campaign is created "scheduled"; the scheduler only sends
// "active" campaigns, so sending starts when its status is set to active.

export interface CampaignRow {
    id: string;
    name: string;
    status: string;
    sent_at: string | null;
    created_at: string;
    updated_at?: string;
    delay_min_minutes: number;
    delay_max_minutes: number;
    audience_id: string | null;
    template_id: string | null;
}

export interface CampaignStats {
    total: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    pending: number;
}

export const CAMPAIGN_STATUSES = ["active", "inactive", "completed", "paused"] as const;
export type CampaignStatusValue = (typeof CAMPAIGN_STATUSES)[number];

// an ack moves a message on from "sent" to "delivered" and "read": all three were sent
const SENT_STATUSES = ["sent", "delivered", "read"];

type LogLike = { status: string; delivered_at: string | null; read_at: string | null };
type SendingLogRow = LogLike & { id: string; contact_id: string; sent_at: string | null; error_message?: string | null; created_at: string };

const statsOf = (logs: LogLike[]): CampaignStats => ({
    total: logs.length,
    sent: logs.filter((l) => SENT_STATUSES.includes(l.status)).length,
    delivered: logs.filter((l) => l.delivered_at !== null).length,
    read: logs.filter((l) => l.read_at !== null).length,
    failed: logs.filter((l) => l.status === "failed").length,
    pending: logs.filter((l) => l.status === "pending").length,
});

const db = () => getDb();

export const getCampaign = async (id: string): Promise<ServiceResult<CampaignRow>> => {
    if (!id) return errResult("invalid_input", "campaign id is required");
    const { data, error } = await db().from("whatsapp_campaigns").select("*").eq("id", id).maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No campaign with id ${id}`);
    return okResult(data as CampaignRow);
};

/** Campaigns, newest first, each with its sending stats. */
export const listCampaignsWithStats = async (opts: { limit?: number; status?: string } = {}): Promise<ServiceResult<(CampaignRow & { stats: CampaignStats })[]>> => {
    let query = db().from("whatsapp_campaigns").select("*").order("created_at", { ascending: false });
    if (opts.status) query = query.eq("status", opts.status);
    if (opts.limit !== undefined) query = query.limit(opts.limit);
    const { data, error } = await query;
    if (error) return errResult("internal", error.message);
    const campaigns = (data ?? []) as CampaignRow[];
    const out = await Promise.all(
        campaigns.map(async (campaign) => {
            const { data: logs } = await db().from("whatsapp_sending_log").select("status, delivered_at, read_at").eq("campaign_id", campaign.id);
            return { ...campaign, stats: statsOf((logs ?? []) as LogLike[]) };
        })
    );
    return okResult(out);
};

/** The campaign with its audience and template names, stats and the full sending log (each row with its recipient). */
export const getCampaignDetails = async (
    campaignId: string,
    opts: { logLimit?: number } = {}
): Promise<ServiceResult<{
    campaign: CampaignRow & { whatsapp_audiences: { name: string } | null; whatsapp_templates: { name: string; message_body: string | null; message_type: string | null; payload: unknown } | null };
    stats: CampaignStats;
    logs: (SendingLogRow & { whatsapp_contacts: { phone_number: string; name: string | null } | null })[];
}>> => {
    const found = await getCampaign(campaignId);
    if (found.error !== undefined) return found;
    const row = found.data;
    const [{ data: audience }, { data: template }, { data: logRows, error: logError }] = await Promise.all([
        row.audience_id ? db().from("whatsapp_audiences").select("name").eq("id", row.audience_id).maybeSingle() : Promise.resolve({ data: null }),
        row.template_id ? db().from("whatsapp_templates").select("name, message_body, message_type, payload").eq("id", row.template_id).maybeSingle() : Promise.resolve({ data: null }),
        db().from("whatsapp_sending_log").select("*").eq("campaign_id", campaignId).order("created_at", { ascending: false }),
    ]);
    if (logError) return errResult("internal", logError.message);
    const campaign = { ...row, whatsapp_audiences: audience, whatsapp_templates: template };
    const allLogs = (logRows ?? []) as SendingLogRow[];
    const stats = statsOf(allLogs);
    const shown = opts.logLimit !== undefined ? allLogs.slice(0, opts.logLimit) : allLogs;
    const contactIds = [...new Set(shown.map((l) => l.contact_id))];
    const contacts = new Map<string, { phone_number: string; name: string | null }>();
    for (let i = 0; i < contactIds.length; i += 500) {
        const { data: cs } = await db().from("whatsapp_audience_contacts").select("id, phone_number, name").in("id", contactIds.slice(i, i + 500));
        for (const c of (cs ?? []) as { id: string; phone_number: string; name: string | null }[]) contacts.set(c.id, { phone_number: c.phone_number, name: c.name });
    }
    const logs = shown.map((l) => ({ ...l, whatsapp_contacts: contacts.get(l.contact_id) ?? null }));
    return okResult({ campaign, stats, logs });
};

export interface PreflightResult {
    /** subscribed contacts who have not opted out */
    total: number;
    /** of those, already sent this template */
    sent: number;
    /** of those, not sent this template yet */
    new: number;
    /** subscribed contacts left out because they replied STOP */
    opted_out: number;
    newContactIds: string[];
    allContactIds: string[];
    is_group?: boolean;
    groups?: number;
}

/**
 * Before scheduling: which of the audience's contacts can get this template. Unsubscribed and opted-out numbers are
 * left out; "sent" counts contacts who already got this template in an earlier campaign.
 */
export const checkAudienceForCampaign = async (audienceId: string, templateId: string): Promise<ServiceResult<PreflightResult>> => {
    if (!audienceId || !templateId) return errResult("invalid_input", "audience_id and template_id are required");
    const empty: PreflightResult = { total: 0, sent: 0, new: 0, opted_out: 0, newContactIds: [], allContactIds: [] };

    const { data: audience, error: audienceError } = await db().from("whatsapp_audiences").select("id, is_group").eq("id", audienceId).maybeSingle();
    if (audienceError) return errResult("internal", audienceError.message);
    if (!audience) return errResult("not_found", `No audience with id ${audienceId}`);
    if ((audience as { is_group: boolean }).is_group) {
        const { count, error } = await db().from("whatsapp_groups").select("id", { count: "exact", head: true }).eq("audience_id", audienceId);
        if (error) return errResult("internal", error.message);
        return okResult({ ...empty, is_group: true, groups: count ?? 0 });
    }

    const { data: contacts, error: contactsError } = await db()
        .from("whatsapp_audience_contacts")
        .select("id, phone_number")
        .eq("audience_id", audienceId)
        .eq("subscription_status", "subscribed");
    if (contactsError) return errResult("internal", contactsError.message);
    if (!contacts || contacts.length === 0) return okResult(empty);

    const stop = await optedOutDigits();
    if (stop.error !== undefined) return stop;
    const all = contacts as { id: string; phone_number: string }[];
    const allowed = all.filter((c) => !stop.data.has(phoneDigits(c.phone_number)));
    const optedOut = all.length - allowed.length;
    const contactIds = allowed.map((c) => c.id);
    if (contactIds.length === 0) return okResult({ ...empty, opted_out: optedOut });

    const { data: withTemplate, error: campaignsError } = await db().from("whatsapp_campaigns").select("id").eq("template_id", templateId);
    if (campaignsError) return errResult("internal", campaignsError.message);

    let sentIds = new Set<string>();
    if ((withTemplate ?? []).length > 0) {
        const campaignIds = (withTemplate as { id: string }[]).map((c) => c.id);
        const { data: sentLogs, error: logError } = await db()
            .from("whatsapp_sending_log")
            .select("contact_id")
            .in("campaign_id", campaignIds)
            .in("contact_id", contactIds)
            .in("status", SENT_STATUSES);
        if (logError) return errResult("internal", logError.message);
        sentIds = new Set((sentLogs as { contact_id: string }[]).map((l) => l.contact_id));
    }
    const fresh = allowed.filter((c) => !sentIds.has(c.id));
    return okResult({
        total: allowed.length,
        sent: sentIds.size,
        new: fresh.length,
        opted_out: optedOut,
        newContactIds: fresh.map((c) => c.id),
        allContactIds: contactIds,
    });
};

export interface ScheduleInput {
    audienceId: string;
    templateId: string;
    delayMin: number;
    delayMax: number;
    /** the exact contacts (dashboard). Leave out to use `mode`. */
    contactIds?: string[];
    /** without contactIds: "new" = only contacts who have not had this template, "all" = every subscribed contact */
    mode?: "new" | "all";
    name?: string;
}

/**
 * Create a campaign (status "scheduled") and one pending sending-log row per contact. Contacts who opted out or
 * are not subscribed members of the audience are dropped. A group audience gets its group rows from the database.
 */
export const scheduleCampaign = async (input: ScheduleInput): Promise<ServiceResult<{ campaign_id: string; scheduled: number; skipped: number; status: "scheduled" }>> => {
    const { audienceId, templateId } = input;
    if (!audienceId || !templateId) return errResult("invalid_input", "audience_id and template_id are required");
    if (input.contactIds && input.contactIds.length === 0) return errResult("invalid_input", "No contacts were selected to be scheduled.");
    const delayMin = Number(input.delayMin);
    const delayMax = Number(input.delayMax);
    if (!Number.isInteger(delayMin) || !Number.isInteger(delayMax) || delayMin < 0 || delayMax < delayMin || delayMax > 10080) {
        return errResult("invalid_input", "delay_min and delay_max are whole minutes, 0-10080, with delay_min <= delay_max");
    }

    const { data: template, error: templateError } = await db().from("whatsapp_templates").select("name").eq("id", templateId).maybeSingle();
    if (templateError) return errResult("internal", `Database error: ${templateError.message}`);
    if (!template) return errResult("not_found", `No template with id ${templateId}`);

    const check = await checkAudienceForCampaign(audienceId, templateId);
    if (check.error !== undefined) return check;
    const isGroup = Boolean(check.data.is_group);

    let ids: string[] = [];
    let skipped = 0;
    if (isGroup) {
        if (!check.data.groups) return errResult("invalid_input", "This group audience has no linked groups.");
    } else if (input.contactIds) {
        const allowed = new Set(check.data.allContactIds);
        const unique = [...new Set(input.contactIds)];
        ids = unique.filter((id) => allowed.has(id));
        skipped = unique.length - ids.length;
        if (ids.length === 0) return errResult("invalid_input", "None of the selected contacts can be messaged (opted out, unsubscribed or not in this audience).");
    } else {
        ids = input.mode === "all" ? check.data.allContactIds : check.data.newContactIds;
        skipped = check.data.opted_out;
        if (ids.length === 0) return errResult("invalid_input", input.mode === "all" ? "No subscribed contacts in this audience." : "Every subscribed contact has already had this template; use mode \"all\" to send again.");
    }

    const { data: campaign, error: campaignError } = await db()
        .from("whatsapp_campaigns")
        .insert({
            name: input.name?.trim() || (template as { name: string }).name,
            status: "scheduled",
            audience_id: audienceId,
            template_id: templateId,
            delay_min_minutes: delayMin,
            delay_max_minutes: delayMax,
        })
        .select("id")
        .single();
    if (campaignError) return errResult("internal", `Failed to schedule campaign: ${campaignError.message}`);
    const campaignId = (campaign as { id: string }).id;

    if (ids.length) {
        const { error: logError } = await db()
            .from("whatsapp_sending_log")
            .insert(ids.map((contactId) => ({ campaign_id: campaignId, contact_id: contactId, status: "pending" })));
        if (logError) return errResult("internal", `Failed to create sending log: ${logError.message}`);
    }
    return okResult({ campaign_id: campaignId, scheduled: isGroup ? check.data.groups ?? 0 : ids.length, skipped, status: "scheduled" });
};

/** A new campaign with the same audience, template and delays, to every subscribed, not opted-out contact. */
export const resendCampaign = async (campaignId: string, name?: string): Promise<ServiceResult<{ campaign_id: string; scheduled: number; skipped: number; status: "scheduled" }>> => {
    const found = await getCampaign(campaignId);
    if (found.error !== undefined) return errResult(found.error, found.error === "not_found" ? found.message : `Failed to fetch campaign: ${found.message}`);
    const original = found.data;
    if (!original.audience_id || !original.template_id) return errResult("invalid_input", "Campaign is missing audience or template information");
    const check = await checkAudienceForCampaign(original.audience_id, original.template_id);
    if (check.error !== undefined) return check;
    if (!check.data.is_group && check.data.allContactIds.length === 0) return errResult("invalid_input", "No subscribed contacts found in the audience");
    return scheduleCampaign({
        audienceId: original.audience_id,
        templateId: original.template_id,
        delayMin: original.delay_min_minutes,
        delayMax: original.delay_max_minutes,
        mode: "all",
        name: `${name?.trim() || original.name} (Resend)`,
    });
};

/** active (starts or resumes sending), paused, inactive or completed. "scheduled" puts a paused campaign back as scheduled. */
export const setCampaignStatus = async (campaignId: string, status: string): Promise<ServiceResult<{ id: string; status: string }>> => {
    if (![...CAMPAIGN_STATUSES, "scheduled"].includes(status)) return errResult("invalid_input", "Invalid status value");
    const { data, error } = await db().from("whatsapp_campaigns").update({ status }).eq("id", campaignId).select("id, status").maybeSingle();
    if (error) return errResult("internal", error.message);
    if (!data) return errResult("not_found", `No campaign with id ${campaignId}`);
    return okResult(data as { id: string; status: string });
};

/** Deletes the campaign and its sending log. */
export const deleteCampaign = async (campaignId: string): Promise<ServiceResult<{ id: string; deleted: true }>> => {
    const found = await getCampaign(campaignId);
    if (found.error !== undefined) return found;
    const { error } = await db().from("whatsapp_campaigns").delete().eq("id", campaignId);
    if (error) return errResult("internal", error.message);
    return okResult({ id: campaignId, deleted: true });
};
