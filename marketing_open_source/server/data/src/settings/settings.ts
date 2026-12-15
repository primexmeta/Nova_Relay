import { getDb } from "../../../../lib/db";
import { getAiStatus } from "../../../../lib/ai/config";
import { AI_FEATURES } from "../../../../lib/ai/features";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

// Settings that the API and MCP may read or change. Never returned here (D11): the public API key (phone_secret),
// the outgoing webhook URL and password, AI provider keys, the owner's password and profile.

type Row = Record<string, unknown>;

// ─── sending limits, breaks and cooldowns ────────────────────────────────────────────────────────────────────────

export type CampaignSending = { message_count: number; time_frame_minutes: number; break_min_minutes: number; break_max_minutes: number };
export type ApiSending = CampaignSending & { cooldown_min_seconds: number; cooldown_max_seconds: number };
export type SendingSettings = {
    /** campaigns: at most message_count sends per time_frame_minutes, then a random break */
    campaign: CampaignSending;
    /** REST API and automation sends: the same, plus a random cooldown between messages */
    api: ApiSending;
};

const CAMPAIGN_COLS = "id, message_count, time_frame_minutes, break_min_minutes, break_max_minutes";
const API_COLS = `${CAMPAIGN_COLS}, cooldown_min_seconds, cooldown_max_seconds`;
const CAMPAIGN_DEFAULTS: CampaignSending = { message_count: 100, time_frame_minutes: 60, break_min_minutes: 5, break_max_minutes: 15 };
const API_DEFAULTS: ApiSending = { message_count: 100, time_frame_minutes: 60, break_min_minutes: 30, break_max_minutes: 60, cooldown_min_seconds: 2, cooldown_max_seconds: 5 };

const pick = <T extends object>(row: Row | null, defaults: T): T => {
    const out = { ...defaults } as Record<string, unknown>;
    for (const k of Object.keys(defaults)) if (row && row[k] != null) out[k] = Number(row[k]);
    return out as T;
};

const readRows = async (): Promise<ServiceResult<{ campaign: Row | null; api: Row | null }>> => {
    const db = getDb();
    const [c, a] = await Promise.all([
        db.from("whatsapp_settings").select(CAMPAIGN_COLS).limit(1).maybeSingle(),
        db.from("whatsapp_api_settings").select(API_COLS).limit(1).maybeSingle(),
    ]);
    if (c.error) return errResult("internal", c.error.message);
    if (a.error) return errResult("internal", a.error.message);
    return okResult({ campaign: (c.data as Row | null) ?? null, api: (a.data as Row | null) ?? null });
};

/** Campaign and API send limits, breaks and cooldowns. */
export const getSendingSettings = async (): Promise<ServiceResult<SendingSettings>> => {
    const rows = await readRows();
    if (rows.error !== undefined) return rows;
    return okResult({ campaign: pick(rows.data.campaign, CAMPAIGN_DEFAULTS), api: pick(rows.data.api, API_DEFAULTS) });
};

export type SendingSettingsPatch = { campaign?: Partial<CampaignSending>; api?: Partial<ApiSending> };

const validate = (s: Record<string, number>, label: string): string | null => {
    for (const [k, v] of Object.entries(s)) if (!Number.isInteger(v)) return `${label}.${k} must be a whole number`;
    if (s.message_count < 1 || s.message_count > 100000) return `${label}.message_count must be 1-100000`;
    if (s.time_frame_minutes < 1 || s.time_frame_minutes > 10080) return `${label}.time_frame_minutes must be 1-10080`;
    if (s.break_min_minutes < 0 || s.break_max_minutes < 0) return `${label} breaks must be 0 or more`;
    if (s.break_min_minutes > s.break_max_minutes) return `${label}.break_min_minutes cannot be more than break_max_minutes`;
    if ("cooldown_min_seconds" in s) {
        if (s.cooldown_min_seconds < 0 || s.cooldown_max_seconds < 0) return `${label} cooldowns must be 0 or more`;
        if (s.cooldown_min_seconds > s.cooldown_max_seconds) return `${label}.cooldown_min_seconds cannot be more than cooldown_max_seconds`;
    }
    return null;
};

/** Change any of the campaign or API send settings; fields left out keep their value. */
export const updateSendingSettings = async (patch: SendingSettingsPatch): Promise<ServiceResult<SendingSettings>> => {
    if (!patch || (!patch.campaign && !patch.api)) return errResult("invalid_input", "Give campaign and/or api settings to change");
    const rows = await readRows();
    if (rows.error !== undefined) return rows;
    const db = getDb();
    const now = new Date().toISOString();

    const save = async (table: "whatsapp_settings" | "whatsapp_api_settings", existing: Row | null, values: Record<string, number>) => {
        const q = existing?.id
            ? db.from(table).update({ ...values, updated_at: now }).eq("id", existing.id)
            : db.from(table).insert({ ...values, updated_at: now });
        const { error } = await q;
        return error ? error.message : null;
    };

    // check both before writing either
    const keys = (o: object) => Object.keys(o);
    let campaign: CampaignSending | null = null;
    let api: ApiSending | null = null;
    if (patch.campaign) {
        const bad = keys(patch.campaign).find((k) => !keys(CAMPAIGN_DEFAULTS).includes(k));
        if (bad) return errResult("invalid_input", `Unknown campaign setting: ${bad}`);
        campaign = { ...pick(rows.data.campaign, CAMPAIGN_DEFAULTS), ...patch.campaign };
        const msg = validate(campaign, "campaign");
        if (msg) return errResult("invalid_input", msg);
    }
    if (patch.api) {
        const bad = keys(patch.api).find((k) => !keys(API_DEFAULTS).includes(k));
        if (bad) return errResult("invalid_input", `Unknown api setting: ${bad}`);
        api = { ...pick(rows.data.api, API_DEFAULTS), ...patch.api };
        const msg = validate(api, "api");
        if (msg) return errResult("invalid_input", msg);
    }
    if (campaign) {
        const e = await save("whatsapp_settings", rows.data.campaign, campaign);
        if (e) return errResult("internal", e);
    }
    if (api) {
        const e = await save("whatsapp_api_settings", rows.data.api, api);
        if (e) return errResult("internal", e);
    }
    return getSendingSettings();
};

// ─── log groups ──────────────────────────────────────────────────────────────────────────────────────────────────

export type LogGroups = {
    /** groups told when a campaign message fails */
    campaign_logs: string[];
    /** groups told when an API or group send fails */
    api_logs: string[];
};

const splitIds = (v: unknown): string[] => String(v ?? "").split(",").map((x) => x.trim()).filter(Boolean);

/** The WhatsApp groups that get failure notices for campaigns and for API sends. */
export const getLogGroups = async (): Promise<ServiceResult<LogGroups>> => {
    const { data, error } = await getDb().from("whatsapp_settings").select("campaign_logs, api_logs").limit(1).maybeSingle();
    if (error) return errResult("internal", error.message);
    return okResult({ campaign_logs: splitIds(data?.campaign_logs), api_logs: splitIds(data?.api_logs) });
};

const GROUP_ID = /^[\d-]{5,40}@g\.us$/;

/** Set the campaign and/or API log groups (group ids like 1203…@g.us); an empty list turns notices off. */
export const setLogGroups = async (input: { campaign_logs?: string[] | null; api_logs?: string[] | null }): Promise<ServiceResult<LogGroups>> => {
    const patch: Record<string, string | null> = {};
    for (const key of ["campaign_logs", "api_logs"] as const) {
        const v = input?.[key];
        if (v === undefined) continue;
        const ids = [...new Set((v ?? []).map((x) => String(x).trim()).filter(Boolean))];
        const bad = ids.find((id) => !GROUP_ID.test(id));
        if (bad) return errResult("invalid_input", `${key}: "${bad}" is not a WhatsApp group id (…@g.us)`);
        if (ids.length > 20) return errResult("invalid_input", `${key}: at most 20 groups`);
        patch[key] = ids.length ? ids.join(",") : null;
    }
    if (!Object.keys(patch).length) return errResult("invalid_input", "Give campaign_logs and/or api_logs");
    const db = getDb();
    const { data: row, error: readError } = await db.from("whatsapp_settings").select("id").limit(1).maybeSingle();
    if (readError) return errResult("internal", readError.message);
    const values = { ...patch, updated_at: new Date().toISOString() };
    const { error } = row?.id ? await db.from("whatsapp_settings").update(values).eq("id", row.id) : await db.from("whatsapp_settings").insert(values);
    if (error) return errResult("internal", error.message);
    return getLogGroups();
};

// ─── branding ────────────────────────────────────────────────────────────────────────────────────────────────────

const BRANDING_COLS = "company_name, tagline, support_email, logo_url, favicon_url, primary_color, secondary_color, accent_color, updated_at";

/** Company name and branding. Never the webhook URL or password. */
export const getSystemBranding = async (): Promise<ServiceResult<Row>> => {
    const { data, error } = await getDb().from("system_settings").select(BRANDING_COLS).limit(1).maybeSingle();
    if (error) return errResult("internal", error.message);
    return okResult((data as Row | null) ?? { company_name: "Nova Relay" });
};

// ─── AI ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type AiSettingsView = {
    configured: boolean;
    main: { connection: string | null; provider: string | null; model: string | null; key_hint: string | null };
    fast: { connection: string | null; provider: string | null; model: string | null; key_hint: string | null };
    /** features pointed at their own model; the rest use their role's */
    feature_overrides: Array<{ feature: string; label: string; connection: string | null; provider: string | null; model: string | null }>;
    connections: Array<{ id: string; name: string; provider: string; key_hint: string | null; unreadable: boolean }>;
};

/** Whether AI is set up, which model the main and fast roles use, and each key's last 4 characters. Never a key. */
export const getAiSettings = async (): Promise<ServiceResult<AiSettingsView>> => {
    try {
        const status = await getAiStatus();
        const conn = (id: string | null | undefined) => status.connections.find((c) => c.id === id) ?? null;
        const role = (slot: "main" | "fast") => {
            const ch = status.choices[slot];
            const c = conn(ch?.credentialId);
            return { connection: c?.name ?? null, provider: c?.type ?? null, model: ch?.model ?? null, key_hint: c?.hint ?? null };
        };
        return okResult({
            configured: status.configured,
            main: role("main"),
            fast: role("fast"),
            feature_overrides: AI_FEATURES.filter((f) => status.choices[f.key]?.credentialId).map((f) => {
                const ch = status.choices[f.key]!;
                const c = conn(ch.credentialId);
                return { feature: f.key, label: f.label, connection: c?.name ?? null, provider: c?.type ?? null, model: ch.model };
            }),
            connections: status.connections.map((c) => ({ id: c.id, name: c.name, provider: c.type, key_hint: c.hint, unreadable: c.unreadable })),
        });
    } catch (e) {
        return errResult("internal", e instanceof Error ? e.message : String(e));
    }
};
