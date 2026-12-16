// Master switches for automatic replies (automation_settings): AI replies on/off, conditional flows on/off, AI reply delay.
// Shared by the dashboard, /v1/automations/settings and the automation MCP server. Saves with an upsert (F2).

import { getDb } from "../../../../lib/db";
import { okResult, errResult, type ServiceResult } from "../../../config/src/apiResult";

export type AutomationMasterSettings = {
    id: string | null;
    platform: "whatsapp";
    ai_enabled: boolean;
    conditional_enabled: boolean;
    ai_reply_delay_seconds: number;
    created_at: string | null;
    updated_at: string | null;
};

export type AutomationMasterSettingsPatch = Partial<Pick<AutomationMasterSettings, "ai_enabled" | "conditional_enabled" | "ai_reply_delay_seconds">>;

const DEFAULTS: AutomationMasterSettings = {
    id: null,
    platform: "whatsapp",
    ai_enabled: false,
    conditional_enabled: false,
    ai_reply_delay_seconds: 30,
    created_at: null,
    updated_at: null,
};

/** The saved row, or the defaults when nothing was saved yet. */
export const getAutomationMasterSettings = async (): Promise<ServiceResult<AutomationMasterSettings>> => {
    const { data, error } = await getDb().from("automation_settings").select("*").eq("platform", "whatsapp").maybeSingle();
    if (error) return errResult("internal", error.message);
    return okResult(data ? { ...DEFAULTS, ...(data as Partial<AutomationMasterSettings>) } : { ...DEFAULTS });
};

/** Save only the fields given. Creates the row the first time. */
export const saveAutomationMasterSettings = async (patch: AutomationMasterSettingsPatch): Promise<ServiceResult<AutomationMasterSettings>> => {
    const values: Record<string, unknown> = {};
    if (patch.ai_enabled !== undefined) {
        if (typeof patch.ai_enabled !== "boolean") return errResult("invalid_input", "ai_enabled must be true or false");
        values.ai_enabled = patch.ai_enabled;
    }
    if (patch.conditional_enabled !== undefined) {
        if (typeof patch.conditional_enabled !== "boolean") return errResult("invalid_input", "conditional_enabled must be true or false");
        values.conditional_enabled = patch.conditional_enabled;
    }
    if (patch.ai_reply_delay_seconds !== undefined) {
        const n = Number(patch.ai_reply_delay_seconds);
        if (!Number.isInteger(n) || n < 0 || n > 3600) return errResult("invalid_input", "ai_reply_delay_seconds must be a whole number from 0 to 3600");
        values.ai_reply_delay_seconds = n;
    }
    if (!Object.keys(values).length) return errResult("invalid_input", "Give at least one of ai_enabled, conditional_enabled, ai_reply_delay_seconds");

    const { data, error } = await getDb()
        .from("automation_settings")
        .upsert({ platform: "whatsapp", ...values, updated_at: new Date().toISOString() }, { onConflict: "platform" })
        .select("*")
        .single();
    if (error) return errResult("internal", error.message);
    return okResult({ ...DEFAULTS, ...(data as Partial<AutomationMasterSettings>) });
};
